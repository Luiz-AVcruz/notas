//! O acervo num banco SQLite. O que chega num pedido entra inteiro, com a busca e os vínculos, ou nada entra.
use crate::{acervo::{agora_ms, hora_iso, nome_valido}, validar};
use rusqlite::{config::DbConfig, Connection, OpenFlags, OptionalExtension, Row, Transaction, TransactionBehavior, params};
use serde::Deserialize;
use serde_json::{Map, Value, json, value::RawValue};
use std::collections::{BTreeMap, BTreeSet, HashSet};
use std::fmt::Write as _;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

pub type R<T> = Result<T, Box<dyn std::error::Error + Send + Sync>>;
const FORMATO: i64 = 3;
/// "Nota" em ASCII. Diz de que programa é o banco.
const DONO: i64 = 0x4E6F7461;
/// Os comentários ficam gravados no próprio banco e explicam o formato a quem abrir uma cópia sem o Notas.
const TABELAS: &str = "
CREATE TABLE itens( -- notas, quadros, áudios, imagens, vídeos e PDFs
  n INTEGER PRIMARY KEY, -- número interno, usado pela busca
  id TEXT NOT NULL UNIQUE, -- código permanente, o mesmo que aparece nos vínculos
  tipo TEXT NOT NULL CHECK(tipo IN ('nota', 'audio', 'imagem', 'video', 'quadro', 'pdf')),
  titulo TEXT NOT NULL,
  criado TEXT NOT NULL,
  alterado TEXT NOT NULL,
  apagado TEXT, -- quando foi para a lixeira. Vazio enquanto está no acervo
  versao INTEGER NOT NULL DEFAULT 1, -- aumenta a cada mudança gravada
  arquivo TEXT, -- áudio, imagem ou PDF: nome do arquivo na pasta midia
  conteudo TEXT NOT NULL CHECK(json_valid(conteudo)), -- JSON. Na nota: blocos em content, texto em text, desenhos em tracos
  resto TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(resto)) -- JSON com os outros campos. Em em, a pasta da nota em cada espaço
) STRICT;
CREATE TABLE versoes( -- como cada nota era antes
  id TEXT NOT NULL, -- código da nota
  quando INTEGER NOT NULL, -- milissegundos desde 1970
  item TEXT NOT NULL CHECK(json_valid(item)), -- a nota inteira, em JSON
  PRIMARY KEY(id, quando)
) STRICT, WITHOUT ROWID;
CREATE TABLE preferencias( -- o que se escolhe nas configurações
  nome TEXT PRIMARY KEY,
  valor TEXT NOT NULL
) STRICT, WITHOUT ROWID;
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

/// O que o servidor do protótipo aceita como item.
pub const TIPOS: [&str; 6] = ["nota", "audio", "imagem", "video", "quadro", "pdf"];
/// Uma nota ou um quadro, que têm versões.
pub fn eh_pagina(tipo: &str) -> bool { tipo == "nota" || tipo == "quadro" }
struct Item<'a> { id: String, tipo: String, titulo: String, criado: String, alterado: String, conteudo: &'a RawValue,
    /// Os campos que o banco não separa em colunas, como as pastas, as propriedades e o ícone.
    resto: String }
impl<'a> Item<'a> {
    /// Um arquivo antigo pode não ter todos os campos.
    fn ler(cru: &'a str) -> R<Self> {
        let mut m: BTreeMap<String, &'a RawValue> = serde_json::from_str(cru)?;
        let mut campo = |n: &str| m.remove(n).and_then(|v| serde_json::from_str::<String>(v.get()).ok()).unwrap_or_default();
        let (id, tipo, titulo, criado, alterado) = (campo("id"), campo("tipo"), campo("titulo"), campo("criado"), campo("alterado"));
        if !nome_valido(&id) || !TIPOS.contains(&tipo.as_str()) { return Err("identidade".into()) }
        let conteudo = match m.remove("conteudo").filter(|c| c.get() != "null") { Some(c) => c, None => serde_json::from_str("{}")? };
        Ok(Self { id, tipo, titulo, criado, alterado, conteudo, resto: serde_json::to_string(&m)? })
    }
    fn json(&self) -> String { let mut s = String::new(); item_em_json(&mut s, &self.id, &self.tipo, &self.titulo, &self.criado, &self.alterado, self.conteudo.get(), &self.resto); s }
}
/// Tudo que mudou desde a última gravação.
#[derive(Deserialize, Default)]
struct Lote<'a> {
    #[serde(borrow, default)] itens: Vec<&'a RawValue>,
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
            if e["type"] == "image" { self.usa(&e["fileId"], "incorpora") }
        }
    }
    fn no(&mut self, no: &Value) {
        if let Some(t) = no["text"].as_str() { self.texto.push_str(t) }
        match no["type"].as_str() { Some("material") => self.usa(&no["attrs"]["id"], "incorpora"), Some("vinculo") => self.usa(&no["attrs"]["id"], "aponta"), _ => {} }
        for m in lista(&no["attrs"]["momentos"]) { self.usa(&m["audio"], "toca") }
        self.tracos(&no["attrs"]["tracos"]);
        self.tracos(&no["elementos"]);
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
        "INSERT INTO itens(id, tipo, titulo, criado, alterado, arquivo, conteudo, resto) VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT(id) DO UPDATE SET tipo = excluded.tipo, titulo = excluded.titulo, criado = excluded.criado, alterado = excluded.alterado,
           arquivo = excluded.arquivo, conteudo = excluded.conteudo, resto = excluded.resto, apagado = NULL, versao = versao + 1
         RETURNING n")?.query_row(params![i.id, i.tipo, i.titulo, i.criado, i.alterado, conteudo["arquivo"].as_str(), i.conteudo.get(), i.resto], |r| r.get(0))?;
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
/// Entre uma versão guardada e a seguinte.
pub const INTERVALO_ENTRE_VERSOES: u64 = 10 * 60_000;
/// Das versões, da mais nova para a mais antiga, as que já podem sair: ficam as recentes e, das outras, a última de cada dia.
pub fn versoes_de_sobra(quando: &[u64]) -> Vec<u64> {
    let mut dias = BTreeSet::new();
    quando.iter().enumerate().skip(20).filter(|(k, q)| !dias.insert(*q / 86_400_000) || *k >= 80).map(|(_, q)| *q).collect()
}
/// Guarda a nota como está, antes de outra tomar o lugar dela.
fn guardar_versao(t: &Transaction, id: &str, nova: Option<&Item>) -> R<()> {
    let quando: Vec<u64> = t.prepare_cached("SELECT quando FROM versoes WHERE id = ?1 ORDER BY quando DESC")?.query_map([id], |r| r.get::<_, i64>(0).map(|q| q as u64))?.collect::<Result<_, _>>()?;
    let agora = agora_ms();
    if nova.is_some() && quando.first().is_some_and(|q| agora.saturating_sub(*q) < INTERVALO_ENTRE_VERSOES) { return Ok(()) }
    let antes = t.prepare_cached("SELECT id, tipo, titulo, criado, alterado, conteudo, resto FROM itens WHERE id = ?1 AND apagado IS NULL AND tipo IN ('nota', 'quadro')")?
        .query_row([id], |r| { let mut s = String::new(); linha_em_json(&mut s, r)?; Ok((s, r.get::<_, String>(5)?)) }).optional()?;
    let Some((item, conteudo)) = antes else { return Ok(()) };
    if let Some(n) = nova && serde_json::from_str::<Value>(n.conteudo.get())? == serde_json::from_str::<Value>(&conteudo)? { return Ok(()) }
    t.prepare_cached("INSERT OR REPLACE INTO versoes(id, quando, item) VALUES(?1, ?2, ?3)")?.execute(params![id, agora as i64, item])?;
    for q in versoes_de_sobra(&quando) { t.execute("DELETE FROM versoes WHERE id = ?1 AND quando = ?2", params![id, q as i64])?; }
    Ok(())
}
pub fn agora(c: &Connection) -> R<String> { Ok(c.query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now')", [], |r| r.get(0))?) }

/// Fica ao lado do banco desde a primeira vez. Se o banco sumir, os arquivos de onde ele veio não passam por notas atuais.
const AVISO: &str = "As notas estão no banco.txt";
/// Um aviso, uma edição publicada ou uma cópia só existem se já houve um acervo aqui.
fn ja_houve(raiz: &Path) -> bool {
    raiz.join(AVISO).exists() || tem_copia(raiz) || ["Páginas", "edicao-anterior"].iter().any(|p| raiz.join(p).join("aparencia/edicao.json").exists())
}
fn tem_copia(raiz: &Path) -> bool { std::fs::read_dir(raiz.join("copias")).into_iter().flatten().flatten().any(|e| { let n = e.file_name(); let n = n.to_string_lossy(); n.ends_with(".tar.zst") && !n.starts_with('.') }) }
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
    /// `antes` roda uma vez, logo antes de trazer os arquivos, para terminar neles uma gravação que tenha parado no meio.
    pub fn abrir(raiz: &Path, antes: impl FnOnce() -> std::io::Result<()>) -> R<Self> {
        let recusar = |motivo: String| -> R<Self> {
            let saida = if tem_copia(raiz) { "Abra a cópia mais recente, em copias, e siga o LEIA-ME.txt dela." } else if raiz.join("Páginas").exists() { "Não há cópia. A pasta Páginas guarda as notas da última edição." } else { "Não há cópia nem páginas publicadas. O que estiver na pasta itens é de antes de as notas irem para o banco." };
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
                antes()?;
                let t = c.transaction_with_behavior(TransactionBehavior::Immediate)?;
                t.execute_batch(TABELAS)?;
                for entrada in std::fs::read_dir(raiz.join("itens")).into_iter().flatten() {
                    let entrada = entrada?;
                    let nome = entrada.file_name().to_string_lossy().into_owned();
                    let Some(id) = nome.strip_suffix(".json") else { continue };
                    if trazer(&t, id, &std::fs::read(entrada.path())?).is_err() { ilegiveis.push(nome) }
                }
                trazer_lixeira(&t, raiz, &mut ilegiveis)?;
                trazer_versoes(&t, raiz, &mut ilegiveis)?;
                if let Some(p) = std::fs::read(raiz.join("preferencias.json")).ok().and_then(|p| serde_json::from_slice::<BTreeMap<String, String>>(&p).ok()) { guardar_preferencias(&t, &p)? }
                if let Ok(estudos) = std::fs::read(raiz.join("estudos.json")) {
                    let lidos = serde_json::from_slice::<Value>(&estudos).ok().and_then(|v| validar::consertar_estudos(&v));
                    if let Some((lista, _)) = &lidos { guardar_estudos(&t, &serde_json::from_str::<Vec<&RawValue>>(&lista.to_string())?)? }
                    if !lidos.is_some_and(|(_, inteira)| inteira) {
                        std::fs::write(raiz.join("resgate").join(format!("{}-estudos-ilegivel.json", agora_ms())), &estudos)?;
                        ilegiveis.push("estudos.json".into());
                    }
                }
                t.execute_batch(&format!("PRAGMA application_id = {DONO}; PRAGMA user_version = {FORMATO};"))?;
                t.commit()?;
            }
            2 => aceitar_pdf(&mut c, raiz)?,
            FORMATO => {}
            outro => return Err(format!("o acervo está no formato {outro}, que este programa não conhece").into()),
        }
        c.set_db_config(DbConfig::SQLITE_DBCONFIG_NO_CKPT_ON_CLOSE, false)?;
        // Só depois de o banco estar pronto. Antes, uma queda no meio faria parecer que ele se perdeu.
        if !raiz.join(AVISO).exists() {
            std::fs::write(raiz.join(AVISO), "As notas desta pasta ficam em notas.db. As pastas itens, lixeira e versoes são de antes dele e não mudam mais.\n")?;
            std::fs::File::open(raiz)?.sync_all()?;
        }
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
            "excluir" => Lote { apagar: vec![nome.into()], itens: if corpo.is_empty() { vec![] } else { vec![serde_json::from_slice(corpo)?] }, ..Default::default() },
            "itens" => Lote { itens: vec![serde_json::from_slice(corpo)?], ..Default::default() },
            "estudos" => Lote { estudos: Some(serde_json::from_slice(corpo)?), ..Default::default() },
            _ => serde_json::from_slice(corpo)?,
        };
        let itens: Vec<Item> = lote.itens.iter().map(|i| Item::ler(i.get())).collect::<R<_>>()?;
        // O áudio ou a imagem tem de estar no disco antes do item que o usa. O que vai para a lixeira vai mesmo sem ele.
        for i in itens.iter().filter(|i| !eh_pagina(&i.tipo) && !lote.apagar.contains(&i.id)) {
            #[derive(Deserialize)]
            struct So { arquivo: Option<String> }
            if let So { arquivo: Some(a) } = serde_json::from_str(i.conteudo.get())? && !(crate::acervo::midia_valida(&a) && self.raiz.join("midia").join(&a).exists()) { return Ok(Gravado::FaltaArquivo(a)) }
        }
        let mut c = self.c.lock().unwrap_or_else(|e| e.into_inner());
        let t = c.transaction_with_behavior(TransactionBehavior::Immediate)?;
        for i in &itens { guardar_versao(&t, &i.id, Some(i))?; guardar_item(&t, i)? }
        for id in &lote.apagar { t.execute("UPDATE itens SET apagado = ?1, versao = versao + 1 WHERE id = ?2 AND apagado IS NULL", params![agora(&t)?, id])?; }
        if let Some(e) = &lote.estudos { guardar_estudos(&t, e)? }
        t.commit()?;
        Ok(Gravado::Sim)
    }

    pub fn ler_tudo(&self, sessao: u64) -> R<Vec<u8>> {
        let c = self.c.lock().unwrap_or_else(|e| e.into_inner());
        let mut s = format!("{{\"sessao\":{sessao},\"ilegiveis\":{},\"itens\":[", json!(self.ilegiveis));
        let estudos: Vec<String> = c.prepare("SELECT dados FROM estudos WHERE apagado IS NULL ORDER BY ordem")?.query_map([], |r| r.get(0))?.collect::<Result<_, _>>()?;
        let estudos = if estudos.is_empty() {
            let ems = c.prepare("SELECT id, tipo, resto FROM itens WHERE apagado IS NULL ORDER BY n")?.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get::<_, String>(2)?)))?.map(|l| { let (id, tipo, resto) = l?; Ok((id, tipo, serde_json::from_str::<Value>(&resto)?["em"].take())) }).collect::<R<Vec<_>>>()?;
            espacos_recuperados(&ems).to_string()
        } else { format!("[{}]", estudos.join(",")) };
        let (primeiro, inicios) = primeiro_e_inicios(&serde_json::from_str(&estudos)?);
        let mut primeira = true;
        let mut consulta = c.prepare("SELECT id, tipo, titulo, criado, alterado, conteudo, resto FROM itens WHERE apagado IS NULL ORDER BY n")?;
        let mut linhas = consulta.query([])?;
        while let Some(l) = linhas.next()? {
            if !std::mem::take(&mut primeira) { s.push(',') }
            let (id, tipo): (String, String) = (l.get(0)?, l.get(1)?);
            let mut resto: Value = if eh_pagina(&tipo) { serde_json::from_str(l.get_ref(6)?.as_str()?)? } else { Value::Null };
            if !resto.is_null() && sem_lugar(&id, &tipo, &resto["em"], &inicios) {
                resto["em"] = json!({ &primeiro: "" });
                item_em_json(&mut s, &id, &tipo, &l.get::<_, String>(2)?, &l.get::<_, String>(3)?, &l.get::<_, String>(4)?, &l.get::<_, String>(5)?, &resto.to_string());
            } else { linha_em_json(&mut s, l)? }
        }
        let preferencias: BTreeMap<String, String> = c.prepare("SELECT nome, valor FROM preferencias")?.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;
        write!(s, "],\"estudos\":{estudos},\"preferencias\":{}}}", if preferencias.is_empty() { json!(null) } else { json!(preferencias) })?;
        Ok(s.into_bytes())
    }
    /// O que foi excluído, do mais recente para o mais antigo.
    pub fn lixeira(&self) -> R<Vec<u8>> {
        let c = self.c.lock().unwrap_or_else(|e| e.into_inner());
        let mut consulta = c.prepare("SELECT id, tipo, titulo, criado, alterado, conteudo, resto, apagado FROM itens WHERE apagado IS NOT NULL ORDER BY apagado DESC, n DESC")?;
        let (mut linhas, mut partes) = (consulta.query([])?, vec![]);
        while let Some(l) = linhas.next()? {
            let mut s = format!("{{\"quando\":{},\"item\":", json!(l.get::<_, String>(7)?));
            linha_em_json(&mut s, l)?;
            s.push('}');
            partes.push(s);
        }
        Ok(format!("[{}]", partes.join(",")).into_bytes())
    }
    pub fn versoes(&self, id: &str) -> R<Value> {
        let c = self.c.lock().unwrap_or_else(|e| e.into_inner());
        let lidas: Vec<(i64, String)> = c.prepare("SELECT quando, item FROM versoes WHERE id = ?1 ORDER BY quando DESC")?.query_map([id], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;
        Ok(lidas.iter().filter_map(|(q, i)| Some(versao_para_a_tela(*q as u64, &serde_json::from_str(i).ok()?))).collect())
    }
    /// A pedido da tela, sem esperar o intervalo.
    pub fn guardar_versao(&self, id: &str) -> R<()> {
        let mut c = self.c.lock().unwrap_or_else(|e| e.into_inner());
        let t = c.transaction_with_behavior(TransactionBehavior::Immediate)?;
        guardar_versao(&t, id, None)?;
        Ok(t.commit()?)
    }
    pub fn guardar_preferencias(&self, p: &BTreeMap<String, String>) -> R<()> {
        let mut c = self.c.lock().unwrap_or_else(|e| e.into_inner());
        let t = c.transaction_with_behavior(TransactionBehavior::Immediate)?;
        guardar_preferencias(&t, p)?;
        Ok(t.commit()?)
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
#[allow(clippy::too_many_arguments)]
fn item_em_json(s: &mut String, id: &str, tipo: &str, titulo: &str, criado: &str, alterado: &str, conteudo: &str, resto: &str) {
    let resto = resto.trim().trim_start_matches('{').strip_suffix('}').unwrap_or("").trim();
    let _ = write!(s, "{{\"id\":{},\"tipo\":{},\"titulo\":{},\"criado\":{},\"alterado\":{},\"conteudo\":{conteudo}{}{resto}}}", json!(id), json!(tipo), json!(titulo), json!(criado), json!(alterado), if resto.is_empty() { "" } else { "," });
}
/// Uma linha com id, tipo, titulo, criado, alterado, conteudo e resto, nesta ordem.
pub fn linha_em_json(s: &mut String, l: &Row) -> rusqlite::Result<()> {
    let f = |i: usize| l.get::<_, String>(i);
    item_em_json(s, &f(0)?, &f(1)?, &f(2)?, &f(3)?, &f(4)?, &f(5)?, &f(6)?);
    Ok(())
}
pub fn versao_para_a_tela(quando: u64, item: &Value) -> Value {
    json!({ "id": quando.to_string(), "quando": item["alterado"].as_str().filter(|a| !a.is_empty()).map_or_else(|| json!(hora_iso(quando)), |a| json!(a)), "titulo": item["titulo"], "conteudo": item["conteudo"] })
}
/// O espaço que recebe as páginas que nenhum outro mostra, e as páginas que são o Início de algum.
pub fn primeiro_e_inicios(estudos: &Value) -> (String, HashSet<String>) {
    let lista = estudos.as_array().map(Vec::as_slice).unwrap_or_default();
    (lista.first().and_then(|e| e["id"].as_str()).unwrap_or("").into(), lista.iter().filter_map(|e| Some(e["inicio"].as_str()?.into())).collect())
}
/// Um antigo Início não diz de que espaço era. Sem um lugar, não apareceria nem na biblioteca.
pub fn sem_lugar(id: &str, tipo: &str, em: &Value, inicios: &HashSet<String>) -> bool {
    eh_pagina(tipo) && em.as_object().is_none_or(Map::is_empty) && !inicios.contains(id)
}
/// Sem a lista de espaços, cada nota ainda diz em quais estava. Recebe id, tipo e "em" de cada item.
pub fn espacos_recuperados(itens: &[(String, String, Value)]) -> Value {
    let mut ids: Vec<&str> = vec![];
    for (_, _, em) in itens { for e in em.as_object().into_iter().flat_map(Map::keys) { if !ids.contains(&e.as_str()) { ids.push(e) } } }
    if ids.is_empty() { ids.push("recuperado") }
    ids.iter().enumerate().map(|(k, id)| {
        let nota = itens.iter().find(|(_, tipo, em)| tipo == "nota" && (em.get(*id).is_some() || (k == 0 && em.as_object().is_none_or(Map::is_empty))));
        json!({ "id": id, "nome": format!("Espaço recuperado {}", k + 1), "proximo": "", "alterado": "", "abertas": nota.iter().map(|n| &n.0).collect::<Vec<_>>(), "ativa": 0, "rolagem": {} })
    }).collect()
}
fn guardar_preferencias(t: &Transaction, p: &BTreeMap<String, String>) -> R<()> {
    t.execute("DELETE FROM preferencias", [])?;
    for (nome, valor) in p { t.execute("INSERT INTO preferencias(nome, valor) VALUES(?1, ?2)", params![nome, valor])?; }
    Ok(())
}
/// O nome de um arquivo da lixeira ou de uma versão começa com a hora, em milissegundos.
pub fn hora_do_nome(nome: &str) -> Option<u64> { nome.split(['-', '.']).next()?.parse().ok() }
fn arquivos_de(pasta: &Path) -> Vec<(String, PathBuf)> {
    std::fs::read_dir(pasta).into_iter().flatten().flatten().map(|e| (e.file_name().to_string_lossy().into_owned(), e.path())).collect()
}
/// Do mesmo item, vale a exclusão mais recente. O que está em uso não volta para a lixeira.
fn trazer_lixeira(t: &Transaction, raiz: &Path, ilegiveis: &mut Vec<String>) -> R<()> {
    let mut nomes: Vec<(u64, String, PathBuf)> = arquivos_de(&raiz.join("lixeira")).into_iter().filter_map(|(n, p)| Some((hora_do_nome(&n)?, n, p))).collect();
    nomes.sort_by(|a, b| b.cmp(a));
    for (quando, nome, caminho) in nomes {
        let cru = std::fs::read_to_string(&caminho).unwrap_or_default();
        let Ok(i) = Item::ler(&cru) else { ilegiveis.push(format!("lixeira/{nome}")); continue };
        if t.query_row("SELECT count(*) FROM itens WHERE id = ?1", [&i.id], |r| r.get::<_, i64>(0))? > 0 { continue }
        guardar_item(t, &i)?;
        t.execute("UPDATE itens SET apagado = strftime('%Y-%m-%dT%H:%M:%fZ', ?1 / 1000.0, 'unixepoch') WHERE id = ?2", params![quando as i64, i.id])?;
    }
    Ok(())
}
fn trazer_versoes(t: &Transaction, raiz: &Path, ilegiveis: &mut Vec<String>) -> R<()> {
    for (id, pasta) in arquivos_de(&raiz.join("versoes")) {
        for (nome, caminho) in arquivos_de(&pasta) {
            let Some(quando) = nome.strip_suffix(".json").and_then(|n| n.parse::<i64>().ok()) else { continue };
            let cru = std::fs::read_to_string(&caminho).unwrap_or_default();
            match Item::ler(&cru) { Ok(i) if i.id == id => { t.execute("INSERT OR REPLACE INTO versoes(id, quando, item) VALUES(?1, ?2, ?3)", params![id, quando, i.json()])?; } _ => ilegiveis.push(format!("versoes/{id}/{nome}")) }
        }
    }
    Ok(())
}
/// O formato 2 recusava PDF. Muda só a regra da coluna, sem refazer a tabela, e traz os que ficaram nos arquivos.
fn aceitar_pdf(c: &mut Connection, raiz: &Path) -> R<()> {
    let t = c.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let versao: i64 = t.query_row("PRAGMA schema_version", [], |r| r.get(0))?;
    t.execute_batch("PRAGMA writable_schema = ON")?;
    let mudou = t.execute("UPDATE sqlite_schema SET sql = replace(sql, ?1, ?2) WHERE type = 'table' AND name = 'itens' AND instr(sql, ?1) > 0", ["'video', 'quadro')", "'video', 'quadro', 'pdf')"])?;
    if mudou != 1 { return Err("a tabela de itens não é a do formato 2".into()) }
    t.execute_batch(&format!("PRAGMA schema_version = {}; PRAGMA writable_schema = RESET; PRAGMA user_version = {FORMATO};", versao + 1))?;
    for e in std::fs::read_dir(raiz.join("itens")).into_iter().flatten().flatten() {
        let nome = e.file_name().to_string_lossy().into_owned();
        let (Some(id), Ok(dados)) = (nome.strip_suffix(".json"), std::fs::read(e.path())) else { continue };
        let ja: bool = t.query_row("SELECT EXISTS(SELECT 1 FROM itens WHERE id = ?1)", [id], |r| r.get(0))?;
        if !ja && std::str::from_utf8(&dados).ok().and_then(|d| Item::ler(d).ok()).is_some_and(|i| i.tipo == "pdf") { trazer(&t, id, &dados)? }
    }
    match t.query_row("PRAGMA quick_check(1)", [], |r| r.get::<_, String>(0))?.as_str() { "ok" => Ok(t.commit()?), defeito => Err(defeito.into()) }
}
fn trazer(t: &Transaction, id: &str, dados: &[u8]) -> R<()> {
    let i = Item::ler(std::str::from_utf8(dados)?)?;
    if i.id != id { return Err("identidade".into()) }
    if !validar::item_serve(&serde_json::from_str(i.conteudo.get())?, &serde_json::from_str(&i.resto)?) { return Err("formato".into()) }
    guardar_item(t, &i)
}
