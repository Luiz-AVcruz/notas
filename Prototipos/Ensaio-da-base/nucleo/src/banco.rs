//! O acervo num banco SQLite. O que chega num pedido entra inteiro, com a busca e os vínculos, ou nada entra.
use rusqlite::{config::DbConfig, Connection, OpenFlags, Transaction, TransactionBehavior, params};
use serde::Deserialize;
use serde_json::{Map, Value, json, value::RawValue};
use std::collections::BTreeSet;
use std::fmt::Write as _;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

pub type R<T> = Result<T, Box<dyn std::error::Error + Send + Sync>>;
const FORMATO: i64 = 1;
/// "Nota" em ASCII. Diz de que programa é o banco.
const DONO: i64 = 0x4E6F7461;
/// Os comentários ficam gravados no próprio banco e explicam o formato a quem abrir uma cópia sem o Notas.
const TABELAS: &str = "
CREATE TABLE itens( -- notas, áudios e imagens
  n INTEGER PRIMARY KEY, -- número interno, usado pela busca
  id TEXT NOT NULL UNIQUE, -- código permanente, o mesmo que aparece nos vínculos
  tipo TEXT NOT NULL CHECK(tipo IN ('nota', 'audio', 'imagem')),
  titulo TEXT NOT NULL,
  criado TEXT NOT NULL,
  alterado TEXT NOT NULL,
  apagado TEXT, -- quando foi para a lixeira. Vazio enquanto está no acervo
  versao INTEGER NOT NULL DEFAULT 1, -- aumenta a cada mudança gravada
  arquivo TEXT, -- áudio ou imagem: nome do arquivo na pasta midia
  conteudo TEXT NOT NULL CHECK(json_valid(conteudo)) -- JSON. Na nota: blocos em content, texto em text, desenhos em tracos
) STRICT;
CREATE TABLE usos( -- quem usa o quê. Vem do conteúdo e pode ser refeito a partir dele
  quem INTEGER NOT NULL REFERENCES itens(n) ON DELETE CASCADE,
  usa TEXT NOT NULL, -- código do outro item
  como TEXT NOT NULL CHECK(como IN ('incorpora', 'aponta', 'toca')),
  PRIMARY KEY(quem, usa, como)
) STRICT, WITHOUT ROWID;
CREATE INDEX usado ON usos(usa, como);
CREATE TABLE estudos(
  id TEXT PRIMARY KEY,
  ordem INTEGER NOT NULL,
  apagado TEXT,
  versao INTEGER NOT NULL DEFAULT 1,
  dados TEXT NOT NULL CHECK(json_valid(dados)) -- JSON: nome, próximo passo, notas abertas e, em parada, onde o estudo parou
) STRICT;
CREATE VIRTUAL TABLE busca USING fts5(titulo, texto, content='', contentless_delete=1, tokenize='unicode61 remove_diacritics 2', prefix='2 3');
";

#[derive(Deserialize)]
struct Item<'a> { id: String, tipo: String, titulo: String, criado: String, alterado: String, #[serde(borrow)] conteudo: &'a RawValue }
/// Tudo que mudou desde a última gravação.
#[derive(Deserialize, Default)]
struct Lote<'a> {
    #[serde(borrow, default)] itens: Vec<Item<'a>>,
    #[serde(default)] apagar: Vec<String>,
    #[serde(borrow, default)] estudos: Option<Vec<&'a RawValue>>,
}
pub enum Gravado { Sim, FaltaArquivo(String) }

pub struct Banco { pub raiz: PathBuf, c: Mutex<Connection>, ilegiveis: Vec<String> }

/// O que a busca e os vínculos precisam saber de um conteúdo.
#[derive(Default)]
struct Lido { texto: String, usos: BTreeSet<(String, &'static str)> }
fn lista(v: &Value) -> &[Value] { v.as_array().map_or(&[], Vec::as_slice) }
impl Lido {
    fn usa(&mut self, id: &Value, como: &'static str) { if let Some(id) = id.as_str() { self.usos.insert((id.into(), como)); } }
    fn tracos(&mut self, t: &Value) {
        for e in lista(t) {
            if e["type"] == "text" && let Some(s) = e["originalText"].as_str().or(e["text"].as_str()) { self.texto.push_str(s); self.texto.push('\n') }
            self.usa(&e["customData"]["momento"]["audio"], "toca");
        }
    }
    fn no(&mut self, no: &Value) {
        if let Some(t) = no["text"].as_str() { self.texto.push_str(t) }
        match no["type"].as_str() { Some("material") => self.usa(&no["attrs"]["id"], "incorpora"), Some("vinculo") => self.usa(&no["attrs"]["id"], "aponta"), _ => {} }
        for m in lista(&no["attrs"]["momentos"]) { self.usa(&m["audio"], "toca") }
        self.tracos(&no["attrs"]["tracos"]);
        for m in lista(&no["marks"]) {
            match m["type"].as_str() { Some("risco") => self.tracos(&m["attrs"]["tracos"]), Some("momento") => self.usa(&m["attrs"]["audio"], "toca"), _ => {} }
        }
        for f in lista(&no["content"]) { self.no(f) }
        if no["type"].is_string() && no["type"] != "text" { self.texto.push('\n') }
    }
}

fn derivar(t: &Transaction, n: i64, titulo: &str, conteudo: &Value) -> R<()> {
    let mut l = Lido::default();
    l.no(conteudo);
    t.prepare_cached("DELETE FROM usos WHERE quem = ?1")?.execute([n])?;
    for (usa, como) in &l.usos { t.prepare_cached("INSERT INTO usos(quem, usa, como) VALUES(?1, ?2, ?3)")?.execute(params![n, usa, como])?; }
    t.prepare_cached("DELETE FROM busca WHERE rowid = ?1")?.execute([n])?;
    t.prepare_cached("INSERT INTO busca(rowid, titulo, texto) VALUES(?1, ?2, ?3)")?.execute(params![n, titulo, l.texto])?;
    Ok(())
}
fn guardar_item(t: &Transaction, i: &Item) -> R<()> {
    let conteudo: Value = serde_json::from_str(i.conteudo.get())?;
    let n: i64 = t.prepare_cached(
        "INSERT INTO itens(id, tipo, titulo, criado, alterado, arquivo, conteudo) VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT(id) DO UPDATE SET tipo = excluded.tipo, titulo = excluded.titulo, criado = excluded.criado, alterado = excluded.alterado,
           arquivo = excluded.arquivo, conteudo = excluded.conteudo, apagado = NULL, versao = versao + 1
         RETURNING n")?.query_row(params![i.id, i.tipo, i.titulo, i.criado, i.alterado, conteudo["arquivo"].as_str(), i.conteudo.get()], |r| r.get(0))?;
    derivar(t, n, &i.titulo, &conteudo)
}
fn guardar_estudos(t: &Transaction, estudos: &[&RawValue]) -> R<()> {
    #[derive(Deserialize)]
    struct So { id: String }
    let mut ids = vec![];
    for (ordem, dados) in estudos.iter().enumerate() {
        let So { id } = serde_json::from_str(dados.get())?;
        t.prepare_cached("INSERT INTO estudos(id, ordem, dados) VALUES(?1, ?2, ?3) ON CONFLICT(id) DO UPDATE SET ordem = excluded.ordem, apagado = NULL, versao = versao + (dados <> excluded.dados), dados = excluded.dados")?
            .execute(params![id, ordem as i64, dados.get()])?;
        ids.push(id);
    }
    t.execute("UPDATE estudos SET apagado = ?1, versao = versao + 1 WHERE apagado IS NULL AND id NOT IN (SELECT value FROM json_each(?2))", params![agora(t)?, serde_json::to_string(&ids)?])?;
    Ok(())
}
pub fn agora(c: &Connection) -> R<String> { Ok(c.query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now')", [], |r| r.get(0))?) }

/// Uma edição publicada ou uma cópia só existem se já houve um acervo aqui.
fn ja_houve(raiz: &Path) -> bool {
    tem_copia(raiz) || ["Páginas", "edicao-anterior"].iter().any(|p| raiz.join(p).join("aparencia/edicao.json").exists())
}
fn tem_copia(raiz: &Path) -> bool { std::fs::read_dir(raiz.join("copias")).into_iter().flatten().flatten().any(|e| e.file_name().to_string_lossy().ends_with(".tar.zst")) }
/// Percorre o banco inteiro, com as regras das tabelas. Não percebe uma letra trocada dentro de um texto, o que cabe ao sistema de arquivos.
fn conferir(c: &Connection) -> R<()> {
    let dono = c.query_row("PRAGMA application_id", [], |r| r.get::<_, i64>(0))?;
    let tabelas = c.query_row("SELECT count(*) FROM sqlite_schema", [], |r| r.get::<_, i64>(0))?;
    if tabelas > 0 && dono != DONO { return Err("o arquivo é de outro programa".into()) }
    match c.query_row("PRAGMA quick_check(1)", [], |r| r.get::<_, String>(0))?.as_str() { "ok" => Ok(()), defeito => Err(defeito.into()) }
}

impl Banco {
    /// Se o banco ainda não existe, traz o que houver em arquivos na mesma pasta. Os arquivos ficam onde estão.
    /// Só começa um acervo do zero onde nunca houve outro. Se o que existe não está inteiro, não abre e não mexe em nada:
    /// abrir vazio ou com defeito trocaria as páginas boas na edição seguinte.
    pub fn abrir(raiz: &Path) -> R<Self> {
        let recusar = |motivo: String| -> R<Self> {
            let saida = if tem_copia(raiz) { "Abra a cópia mais recente, em copias, e siga o LEIA-ME.txt dela." } else { "Não há cópia. A pasta Páginas guarda as notas da última edição." };
            Err(format!("{motivo} Nada foi alterado. {saida}").into())
        };
        let perdido = || recusar(format!("Não achei as notas em {}, mas já houve um acervo nesta pasta.", raiz.display()));
        let arquivo = raiz.join("notas.db");
        let vazio = std::fs::metadata(&arquivo).map_or(true, |m| m.len() == 0);
        if vazio && ja_houve(raiz) { return perdido() }
        let mut c = Connection::open(&arquivo)?;
        c.busy_timeout(Duration::from_secs(5))?;
        // Enquanto não se sabe se o banco está inteiro, fechá-lo não pode passar o registro (WAL) para dentro dele.
        c.set_db_config(DbConfig::SQLITE_DBCONFIG_NO_CKPT_ON_CLOSE, true)?;
        if !vazio && let Err(e) = conferir(&c) { return recusar(format!("As notas em {} estão com defeito ({e}).", raiz.display())) }
        // FULL: quando a tela diz que salvou, a nota já sobrevive a uma queda de energia. A variável existe só para o teste provar isso.
        let firmeza = std::env::var("NOTAS_FIRMEZA").ok().filter(|v| ["OFF", "NORMAL"].contains(&v.as_str())).unwrap_or("FULL".into());
        c.execute_batch(&format!("PRAGMA journal_mode = WAL; PRAGMA synchronous = {firmeza}; PRAGMA foreign_keys = ON;"))?;
        let mut ilegiveis = vec![];
        match c.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? {
            0 => {
                if ja_houve(raiz) { return perdido() }
                let t = c.transaction_with_behavior(TransactionBehavior::Immediate)?;
                t.execute_batch(TABELAS)?;
                for entrada in std::fs::read_dir(raiz.join("itens")).into_iter().flatten() {
                    let entrada = entrada?;
                    let nome = entrada.file_name().to_string_lossy().into_owned();
                    let Some(id) = nome.strip_suffix(".json") else { continue };
                    if trazer(&t, id, &std::fs::read(entrada.path())?).is_err() { ilegiveis.push(nome) }
                }
                if let Ok(estudos) = std::fs::read(raiz.join("estudos.json")) {
                    if serde_json::from_slice::<Vec<&RawValue>>(&estudos).map_err(Into::into).and_then(|e| guardar_estudos(&t, &e)).is_err() { ilegiveis.push("estudos.json".into()) }
                }
                t.execute_batch(&format!("PRAGMA application_id = {DONO}; PRAGMA user_version = {FORMATO};"))?;
                t.commit()?;
            }
            FORMATO => {}
            outro => return Err(format!("o acervo está no formato {outro}, que este programa não conhece").into()),
        }
        c.set_db_config(DbConfig::SQLITE_DBCONFIG_NO_CKPT_ON_CLOSE, false)?;
        Ok(Self { raiz: raiz.into(), c: Mutex::new(c), ilegiveis })
    }
    /// Uma conexão à parte, que vê o acervo parado num instante e não segura quem está gravando.
    pub fn leitura(&self) -> R<Connection> {
        let c = Connection::open_with_flags(self.raiz.join("notas.db"), OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX)?;
        c.busy_timeout(Duration::from_secs(5))?;
        Ok(c)
    }

    pub fn gravar(&self, recurso: &str, nome: &str, corpo: &[u8]) -> R<Gravado> {
        let lote = match recurso {
            "itens" if corpo.is_empty() => Lote { apagar: vec![nome.into()], ..Default::default() },
            "itens" => Lote { itens: vec![serde_json::from_slice(corpo)?], ..Default::default() },
            "estudos" => Lote { estudos: Some(serde_json::from_slice(corpo)?), ..Default::default() },
            _ => serde_json::from_slice(corpo)?,
        };
        // O áudio ou a imagem tem de estar no disco antes do item que o usa.
        for i in lote.itens.iter().filter(|i| i.tipo != "nota") {
            #[derive(Deserialize)]
            struct So { arquivo: Option<String> }
            if let So { arquivo: Some(a) } = serde_json::from_str(i.conteudo.get())? && !(crate::acervo::midia_valida(&a) && self.raiz.join("midia").join(&a).exists()) { return Ok(Gravado::FaltaArquivo(a)) }
        }
        let mut c = self.c.lock().unwrap_or_else(|e| e.into_inner());
        let t = c.transaction_with_behavior(TransactionBehavior::Immediate)?;
        for i in &lote.itens { guardar_item(&t, i)? }
        for id in &lote.apagar { t.execute("UPDATE itens SET apagado = ?1, versao = versao + 1 WHERE id = ?2 AND apagado IS NULL", params![agora(&t)?, id])?; }
        if let Some(e) = &lote.estudos { guardar_estudos(&t, e)? }
        t.commit()?;
        Ok(Gravado::Sim)
    }

    pub fn ler_tudo(&self, sessao: u64) -> R<Vec<u8>> {
        let c = self.c.lock().unwrap_or_else(|e| e.into_inner());
        let mut s = format!("{{\"sessao\":{sessao},\"ilegiveis\":{},\"itens\":[", json!(self.ilegiveis));
        let (mut primeira, mut nota) = (true, None);
        let mut consulta = c.prepare("SELECT id, tipo, titulo, criado, alterado, conteudo FROM itens WHERE apagado IS NULL ORDER BY n")?;
        let mut linhas = consulta.query([])?;
        while let Some(l) = linhas.next()? {
            if !std::mem::take(&mut primeira) { s.push(',') }
            let campo = |i: usize| -> R<String> { Ok(l.get(i)?) };
            if nota.is_none() && campo(1)? == "nota" { nota = Some(campo(0)?) }
            item_em_json(&mut s, &campo(0)?, &campo(1)?, &campo(2)?, &campo(3)?, &campo(4)?, l.get_ref(5)?.as_str()?);
        }
        let estudos: Vec<String> = c.prepare("SELECT dados FROM estudos WHERE apagado IS NULL ORDER BY ordem")?.query_map([], |r| r.get(0))?.collect::<Result<_, _>>()?;
        let estudos = if estudos.is_empty() { json!([{ "id": "recuperado", "nome": "Estudo", "proximo": "", "alterado": "", "abertas": nota.iter().collect::<Vec<_>>(), "ativa": 0, "rolagem": {} }]).to_string() } else { format!("[{}]", estudos.join(",")) };
        write!(s, "],\"estudos\":{estudos}}}")?;
        Ok(s.into_bytes())
    }

    /// Refaz a busca e os vínculos a partir do conteúdo.
    pub fn refazer_busca(&self) -> R<usize> {
        let mut c = self.c.lock().unwrap_or_else(|e| e.into_inner());
        let t = c.transaction_with_behavior(TransactionBehavior::Immediate)?;
        t.execute_batch("DELETE FROM usos; INSERT INTO busca(busca) VALUES('delete-all');")?;
        let todos: Vec<(i64, String, String)> = t.prepare("SELECT n, titulo, conteudo FROM itens")?.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?.collect::<Result<_, _>>()?;
        for (n, titulo, conteudo) in &todos { derivar(&t, *n, titulo, &serde_json::from_str(conteudo)?)? }
        t.commit()?;
        Ok(todos.len())
    }
}
/// O conteúdo segue letra por letra como foi gravado.
pub fn item_em_json(s: &mut String, id: &str, tipo: &str, titulo: &str, criado: &str, alterado: &str, conteudo: &str) {
    let _ = write!(s, "{{\"id\":{},\"tipo\":{},\"titulo\":{},\"criado\":{},\"alterado\":{},\"conteudo\":{conteudo}}}", json!(id), json!(tipo), json!(titulo), json!(criado), json!(alterado));
}
/// Um arquivo do ensaio anterior, que pode não ter todos os campos.
fn trazer(t: &Transaction, id: &str, dados: &[u8]) -> R<()> {
    let m: Map<String, Value> = serde_json::from_slice(dados)?;
    #[derive(Deserialize)]
    struct So<'a> { #[serde(borrow)] conteudo: Option<&'a RawValue> }
    let So { conteudo } = serde_json::from_slice(dados)?;
    let campo = |n: &str| m.get(n).and_then(Value::as_str).unwrap_or("").to_string();
    if campo("id") != id || !["nota", "audio", "imagem"].contains(&campo("tipo").as_str()) { return Err("identidade".into()) }
    let vazio = RawValue::from_string("{}".into())?;
    guardar_item(t, &Item { id: id.into(), tipo: campo("tipo"), titulo: campo("titulo"), criado: campo("criado"), alterado: campo("alterado"), conteudo: conteudo.unwrap_or(&vazio) })
}
