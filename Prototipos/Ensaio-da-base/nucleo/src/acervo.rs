//! Os pedidos da página. Sozinho, guarda o acervo em arquivos, como o `servidor.ts` do protótipo. Com `com_banco`, guarda no SQLite.
use crate::{banco::{Banco, Gravado, INTERVALO_ENTRE_VERSOES, TIPOS, eh_pagina, espacos_recuperados, hora_do_nome, primeiro_e_inicios, sem_lugar, versao_para_a_tela, versoes_de_sobra}, copia, pdf, validar, edicao::{Edicoes, Publicada}};
use serde_json::{Map, Value, json};
use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::io::{Read, Seek, SeekFrom, Write};
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

/// Um pedido da página, sem depender de como ele chegou: protocolo próprio ou servidor local.
#[derive(Default)]
pub struct Pedido {
    pub metodo: String,
    pub caminho: String,
    pub consulta: String,
    pub x_notas: Option<String>,
    /// O pedido veio de uma página que não é a do Notas.
    pub de_fora: bool,
    pub faixa: Option<String>,
    pub corpo: Vec<u8>,
}
pub struct Resposta {
    pub codigo: u16,
    pub tipo: &'static str,
    pub extras: Vec<(&'static str, String)>,
    pub corpo: Vec<u8>,
}
impl Resposta {
    pub fn nova(codigo: u16, tipo: &'static str, corpo: Vec<u8>) -> Self {
        Self { codigo, tipo, extras: vec![], corpo }
    }
    pub fn json(codigo: u16, valor: &Value) -> Self {
        Self::nova(codigo, "application/json; charset=utf-8", serde_json::to_vec(valor).unwrap_or_default())
    }
    pub fn erro(codigo: u16, texto: &str) -> Self {
        Self::json(codigo, &json!({ "erro": texto }))
    }
    pub fn ok() -> Self {
        Self::json(200, &json!({ "ok": true }))
    }
}

pub struct Acervo {
    raiz: PathBuf,
    pagina: PathBuf,
    fontes: PathBuf,
    /// Só a última janela aberta grava. As outras são avisadas, em vez de sobrescrever o que é mais novo.
    sessao: Mutex<u64>,
    /// Uma mudança por vez. A janela que abre só lê depois do que a anterior já tinha mandado.
    vez: Mutex<()>,
    /// Pedidos para o mesmo arquivo são atendidos um de cada vez.
    filas: Mutex<HashMap<PathBuf, Arc<Mutex<()>>>>,
    temporarios: AtomicU64,
    /// Como o Notas viu cada nota pela última vez. Se o arquivo está diferente, outro programa mexeu nele.
    conhecidos: Mutex<HashMap<String, Estado>>,
    /// O que outro programa escreveu e já está guardado, para não ser guardado de novo na mesma gravação.
    ja_guardados: Mutex<HashMap<String, Estado>>,
    banco: Option<(Banco, Edicoes)>,
}

pub fn agora_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}
/// A hora como a tela a escreve, em UTC: 2026-12-30T12:00:00.000Z
pub fn hora_iso(ms: u64) -> String {
    let (dias, resto) = ((ms / 86_400_000) as i64, ms % 86_400_000);
    // Conta os dias a partir de 1º de março, para o dia a mais do ano bissexto cair no fim.
    let z = dias + 719_468;
    let (era, d) = (z.div_euclid(146_097), z.rem_euclid(146_097));
    let ano = (d - d / 1_460 + d / 36_524 - d / 146_096) / 365;
    let do_ano = d - (365 * ano + ano / 4 - ano / 100);
    let m = (5 * do_ano + 2) / 153;
    let (dia, mes) = (do_ano - (153 * m + 2) / 5 + 1, if m < 10 { m + 3 } else { m - 9 });
    format!("{:04}-{mes:02}-{dia:02}T{:02}:{:02}:{:02}.{:03}Z", ano + era * 400 + i64::from(mes <= 2), resto / 3_600_000, resto / 60_000 % 60, resto / 1000 % 60, resto % 1000)
}
pub fn nome_valido(nome: &str) -> bool {
    (1..=64).contains(&nome.len()) && nome.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}
fn tipo_de(nome: &str) -> &'static str {
    match nome.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "woff2" => "font/woff2",
        "wav" => "audio/wav",
        "mp3" => "audio/mpeg",
        "flac" => "audio/flac",
        "ogg" | "opus" => "audio/ogg",
        "m4a" => "audio/mp4",
        "webm" => "audio/webm",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "avif" => "image/avif",
        "pdf" => "application/pdf",
        _ => "application/octet-stream",
    }
}
pub fn midia_valida(nome: &str) -> bool {
    let Some((base, extensao)) = nome.rsplit_once('.') else { return false };
    nome_valido(base) && !["html", "js", "mjs", "css", "json", "svg", "woff2"].contains(&extensao) && tipo_de(nome) != "application/octet-stream"
}

/// Um arquivo antigo ou mexido por fora pode não ter todos os campos. Nada, se não for um item.
fn completar(mut item: Map<String, Value>) -> Option<Value> {
    let texto = |n: &str| item.get(n).and_then(Value::as_str).unwrap_or("");
    if !nome_valido(texto("id")) || !TIPOS.contains(&texto("tipo")) { return None }
    for campo in ["criado", "alterado", "titulo"] {
        if !item.get(campo).is_some_and(Value::is_string) { item.insert(campo.into(), json!("")); }
    }
    if item.get("conteudo").is_none_or(Value::is_null) { item.insert("conteudo".into(), json!({})); }
    Some(Value::Object(item))
}
/// Só olha: a janela aberta continua sendo a que grava.
fn espiar(p: &Pedido) -> bool { p.consulta.split('&').any(|c| c.split('=').next() == Some("espiar")) }
fn lote_valido(l: &Value) -> bool {
    let id = |v: &Value| v.as_str().is_some_and(nome_valido);
    let lista = |v: &Value, serve: &dyn Fn(&Value) -> bool| v.is_null() || v.as_array().is_some_and(|a| a.iter().all(serve));
    l.is_object() && lista(&l["itens"], &|i| id(&i["id"])) && lista(&l["apagar"], &id) && (l.get("estudos").is_none() || l["estudos"].is_array())
}

/// O lugar de `estudos.json` a partir da pasta dos itens. Nenhum item pode ter este código.
const ESTUDOS: &str = "../estudos";
/// A data, o tamanho, qual arquivo é e a hora do registro, que muda até quando outro programa devolve a data antiga.
type Estado = (SystemTime, u64, u64, (i64, i64));
fn juntar(mudadas: &mut Vec<String>, outras: Vec<String>) { for id in outras { if !mudadas.contains(&id) { mudadas.push(id) } } }
fn resumir(m: &fs::Metadata) -> Option<Estado> { Some((m.modified().ok()?, m.len(), m.ino(), (m.ctime(), m.ctime_nsec()))) }
fn estado_de(arquivo: &Path) -> Option<Estado> { resumir(&fs::metadata(arquivo).ok()?) }
/// Tira o que uma gravação interrompida deixou. O nome leva o número do processo, e o de um que ainda roda fica.
fn limpar_provisorios(raiz: &Path) {
    let versoes = fs::read_dir(raiz.join("versoes")).into_iter().flatten().flatten().map(|e| e.path());
    for pasta in [raiz.into(), raiz.join("itens"), raiz.join("midia"), raiz.join("resgate")].into_iter().chain(versoes) {
        for a in fs::read_dir(pasta).into_iter().flatten().flatten() {
            let nome = a.file_name().to_string_lossy().into_owned();
            let partes: Vec<&str> = nome.rsplit('.').take(3).collect();
            if let ["tmp", _, pid] = partes[..] && pid.parse::<u32>().is_ok() && !Path::new("/proc").join(pid).exists() { let _ = fs::remove_file(a.path()); }
        }
    }
}
/// As fontes instaladas que têm as letras do português. Sem o fontconfig, a lista vem vazia.
fn familias(filtro: &str) -> Vec<String> {
    let saida = std::process::Command::new("fc-list").args(["--format", "%{family[0]}\n", filtro]).output().map(|s| s.stdout).unwrap_or_default();
    let mut v: Vec<String> = String::from_utf8_lossy(&saida).lines().map(|l| l.trim().to_string()).filter(|l| !l.is_empty() && !l.starts_with("D050000L") && !l.starts_with("Standard Symbols")).collect();
    v.sort_by_cached_key(|l| (l.to_lowercase(), l.clone()));
    v.dedup();
    v
}
impl Acervo {
    /// `exemplo` é copiado quando o acervo ainda não existe.
    pub fn abrir(raiz: PathBuf, pagina: PathBuf, fontes: PathBuf, exemplo: Option<&Path>) -> std::io::Result<Self> {
        for pasta in ["itens", "midia", "lixeira", "resgate"] {
            fs::create_dir_all(raiz.join(pasta))?;
        }
        limpar_provisorios(&raiz);
        // Sem a lista de espaços, mas com qualquer outra coisa, é um acervo que perdeu a lista, e não um acervo novo.
        let novo = !raiz.join("estudos.json").exists() && !raiz.join("notas.db").exists() && ["itens", "midia", "lixeira", "resgate"].iter().all(|p| fs::read_dir(raiz.join(p)).is_ok_and(|mut d| d.next().is_none()));
        if let (true, Some(exemplo)) = (novo, exemplo) {
            for pasta in ["itens", "midia"] {
                for entrada in fs::read_dir(exemplo.join(pasta))? {
                    let entrada = entrada?;
                    fs::copy(entrada.path(), raiz.join(pasta).join(entrada.file_name()))?;
                }
            }
            fs::copy(exemplo.join("estudos.json"), raiz.join("estudos.json"))?;
        }
        Ok(Self { raiz, pagina, fontes, sessao: Mutex::new(0), vez: Mutex::default(), filas: Mutex::default(), temporarios: AtomicU64::new(0), conhecidos: Mutex::default(), ja_guardados: Mutex::default(), banco: None })
    }
    /// Passa a guardar tudo no SQLite, a começar pelo que já existe em arquivos.
    pub fn com_banco(mut self) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        // A aparência das páginas soltas é a da própria tela, com o pouco que muda fora do aplicativo.
        let mut css = fs::read_dir(self.pagina.join("assets")).into_iter().flatten().flatten().map(|e| e.path()).find(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("index-") && n.ends_with(".css"))).map(fs::read).transpose()?.unwrap_or_default();
        css.extend_from_slice(b"\nhtml,body{height:auto;overflow:auto;user-select:text}.folha{margin:32px auto;transform:none}.som{height:56px;display:flex;align-items:center}.som audio{width:100%;height:40px}a.vinculo,a.etiqueta{text-decoration-thickness:1px}\n");
        self.banco = Some((Banco::abrir(&self.raiz, || self.terminar_lote().map(|_| ()))?, Edicoes::nova(&self.raiz, css)));
        // O que uma queda deixou pela metade. Nenhuma nota cita estes arquivos.
        for sobra in fs::read_dir(self.raiz.join("midia"))?.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "tmp")) { let _ = fs::remove_file(sobra); }
        Ok(self)
    }
    pub fn banco(&self) -> Option<&Banco> { self.banco.as_ref().map(|b| &b.0) }

    fn em_fila<T>(&self, arquivo: &Path, tarefa: impl FnOnce() -> T) -> T {
        let fila = self.filas.lock().unwrap().entry(arquivo.to_path_buf()).or_default().clone();
        let _vez = fila.lock().unwrap_or_else(|e| e.into_inner());
        tarefa()
    }
    /// Quem lê vê o arquivo antigo ou o novo, nunca metade.
    fn gravar(&self, destino: &Path, dados: &[u8]) -> std::io::Result<()> { self.gravar_depois_de(destino, dados, || Ok(())).map(drop) }
    /// "antes" roda com o arquivo novo já pronto, para nada demorado ficar entre ele e a troca.
    fn gravar_depois_de(&self, destino: &Path, dados: &[u8], antes: impl FnOnce() -> std::io::Result<()>) -> std::io::Result<Option<Estado>> {
        let n = self.temporarios.fetch_add(1, Ordering::Relaxed);
        let temporario = destino.with_extension(format!("{}.{n}.tmp", std::process::id()));
        let trocar = || {
            fs::write(&temporario, dados)?;
            // No acervo em SQLite, o arquivo está mesmo no disco antes de alguma nota poder citá-lo.
            if self.banco.is_some() { fs::File::open(&temporario)?.sync_all()? }
            antes()?;
            let arquivo = fs::File::open(&temporario)?;
            let antes = resumir(&arquivo.metadata()?);
            fs::rename(&temporario, destino)?;
            // A troca muda a hora do registro. Se mudou mais que isso, outro programa já escreveu nele, e vale o de antes.
            let depois = resumir(&arquivo.metadata()?);
            let sem_registro = |e: Option<Estado>| e.map(|(data, tamanho, qual, _)| (data, tamanho, qual));
            Ok(if sem_registro(antes) == sem_registro(depois) { depois } else { antes })
        };
        // Com o disco cheio, a sobra da tentativa só pioraria a falta de espaço.
        let estado = trocar().inspect_err(|_: &std::io::Error| { let _ = fs::remove_file(&temporario); })?;
        if let (Some(_), Some(pasta)) = (&self.banco, destino.parent()) { fs::File::open(pasta)?.sync_all()? }
        Ok(estado)
    }

    pub fn atender(&self, p: &Pedido) -> Resposta {
        let partes: Vec<&str> = p.caminho.trim_start_matches('/').splitn(3, '/').collect();
        let resultado = match partes.as_slice() {
            ["api", recurso, resto @ ..] => self.api(p, recurso, resto.first().copied().unwrap_or("")),
            ["fonts", ..] => self.arquivo(&self.fontes, p.caminho.trim_start_matches("/fonts/")),
            _ => self.arquivo(&self.pagina, if p.caminho == "/" { "index.html" } else { p.caminho.trim_start_matches('/') }),
        };
        resultado.unwrap_or_else(|e| {
            eprintln!("{} {}: {e}", p.metodo, p.caminho);
            Resposta::erro(500, &e.to_string())
        })
    }

    fn arquivo(&self, pasta: &Path, nome: &str) -> std::io::Result<Resposta> {
        let nome = nome.replace("%20", " ");
        if nome.split('/').any(|parte| parte == ".." || parte.is_empty()) {
            return Ok(Resposta::erro(404, "não encontrado"));
        }
        match fs::read(pasta.join(&nome)) {
            Ok(dados) => Ok(Resposta::nova(200, tipo_de(&nome), dados)),
            Err(_) => Ok(Resposta::erro(404, "não encontrado")),
        }
    }

    fn api(&self, p: &Pedido, recurso: &str, nome: &str) -> std::io::Result<Resposta> {
        let escrita = p.metodo != "GET" && p.metodo != "HEAD";
        if p.de_fora { return Ok(Resposta::erro(403, "recusado")) }
        // Um cabeçalho próprio impede que outra página aberta no navegador grave aqui.
        if escrita && p.x_notas.is_none() {
            return Ok(Resposta::erro(403, "recusado"));
        }
        if recurso == "resgate" && p.metodo == "PUT" {
            let quem = if nome_valido(nome) { nome } else { "estudos" };
            self.gravar(&self.raiz.join("resgate").join(format!("{}-{}-{quem}.json", agora_ms(), self.temporarios.fetch_add(1, Ordering::Relaxed))), &p.corpo)?;
            return Ok(Resposta::ok());
        }
        if recurso == "fontes" && !escrita { return Ok(Resposta::json(200, &json!({ "todas": familias(":lang=pt"), "codigo": familias(":lang=pt:spacing=100") }))) }
        if recurso == "pdf" {
            let (arquivo, parte) = nome.split_once('/').unwrap_or((nome, ""));
            if !arquivo.ends_with(".pdf") || !midia_valida(arquivo) { return Ok(Resposta::erro(404, "ausente")) }
            return Ok(pdf::atender(&self.raiz.join("midia").join(arquivo), &p.metodo, parte, &p.consulta));
        }
        let _vez = (recurso == "acervo" || escrita && !["midia", "copia", "edicao"].contains(&recurso)).then(|| self.vez.lock().unwrap_or_else(|e| e.into_inner()));
        if escrita && !["midia", "copia", "edicao", "busca"].contains(&recurso) {
            let janela = p.x_notas.as_deref().and_then(|v| v.parse::<u64>().ok());
            let mut sessao = self.sessao.lock().unwrap();
            match janela {
                Some(j) if j >= *sessao && j <= (*sessao).max(agora_ms() + 60_000) => *sessao = j,
                _ => {
                    drop(sessao);
                    let resgatado = recurso == "lote" && p.consulta != "importar" && self.resgatar_lote(&p.corpo).unwrap_or(false);
                    return Ok(Resposta::json(409, &json!({ "erro": "outra janela", "resgatado": resgatado })));
                }
            }
        }
        if let Some(b) = &self.banco && let Some(r) = self.no_banco(b, p, recurso, nome).map_err(std::io::Error::other)? { return Ok(r) }
        match (recurso, p.metodo.as_str()) {
            ("acervo", "GET" | "HEAD") => self.ler_tudo(espiar(p)),
            ("lote" | "estudos", "PUT") | ("itens", "PUT" | "DELETE") => {
                let lido = if p.corpo.is_empty() { Some(Value::Null) } else { serde_json::from_slice::<Value>(&p.corpo).ok() };
                let Some(corpo) = lido else { return Ok(Resposta::erro(400, "formato")) };
                let lote = match (recurso, p.metodo.as_str()) {
                    ("lote", _) => corpo,
                    ("estudos", _) => json!({ "estudos": corpo }),
                    // O que nunca chegou a ser gravado vem inteiro no pedido de exclusão.
                    (_, "DELETE") if corpo.is_null() || corpo["id"] == nome => json!({ "itens": if corpo.is_null() { json!([]) } else { json!([corpo]) }, "apagar": [nome] }),
                    _ if corpo["id"] == nome => json!({ "itens": [corpo] }),
                    _ => return Ok(Resposta::erro(400, "identidade")),
                };
                if !lote_valido(&lote) { return Ok(Resposta::erro(400, "formato")) }
                let de_fora = self.em_fila(&self.raiz.join("gravando.json"), || self.gravar_lote(&lote))?;
                Ok(Resposta::json(200, &json!({ "ok": true, "deFora": de_fora })))
            }
            ("preferencias", "PUT") => {
                if serde_json::from_slice::<BTreeMap<String, String>>(&p.corpo).is_err() { return Ok(Resposta::erro(400, "formato")) }
                self.gravar(&self.raiz.join("preferencias.json"), &p.corpo)?;
                Ok(Resposta::ok())
            }
            ("lixeira", "GET") => {
                let mut nomes: Vec<(u64, String)> = fs::read_dir(self.raiz.join("lixeira"))?.flatten().filter_map(|e| { let n = e.file_name().to_string_lossy().into_owned(); Some((hora_do_nome(&n)?, n)) }).collect();
                nomes.sort_by(|a, b| b.cmp(a));
                let (mut vistos, mut saida) = (std::collections::HashSet::new(), vec![]);
                for (quando, nome) in nomes {
                    let Some(item) = fs::read(self.raiz.join("lixeira").join(nome)).ok().and_then(|b| serde_json::from_slice::<Map<String, Value>>(&b).ok()).and_then(completar) else { continue };
                    if vistos.insert(item["id"].as_str().unwrap_or("").to_string()) { saida.push(json!({ "quando": hora_iso(quando), "item": item })) }
                }
                Ok(Resposta::json(200, &json!(saida)))
            }
            ("versoes", "GET") if nome_valido(nome) => Ok(Resposta::json(200, &self.versoes_de(nome).into_iter().filter_map(|q| {
                Some(versao_para_a_tela(q, &serde_json::from_slice(&fs::read(self.raiz.join("versoes").join(nome).join(format!("{q}.json"))).ok()?).ok()?))
            }).collect())),
            ("versoes", "POST") if nome_valido(nome) => { self.em_fila(&self.raiz.join("gravando.json"), || self.guardar_versao(nome, None))?; Ok(Resposta::ok()) }
            ("midia", "PUT") if midia_valida(nome) => {
                let caminho = self.raiz.join("midia").join(nome);
                let desde = p.consulta.split('&').find_map(|c| c.strip_prefix("desde=")).and_then(|v| v.parse::<u64>().ok()).unwrap_or(0);
                // Uma gravação em andamento é da janela mais recente. O arquivo inteiro, que vem no fim, é aceito de qualquer uma.
                let antiga = p.x_notas.as_deref().and_then(|v| v.parse::<u64>().ok()).is_some_and(|j| j < *self.sessao.lock().unwrap());
                if antiga && p.consulta.split('&').any(|c| c.starts_with("desde=")) { return Ok(Resposta::erro(409, "outra janela")) }
                self.em_fila(&caminho, || {
                    // Pedaço de uma gravação em andamento: entra no fim, se for mesmo a continuação do que já está aqui.
                    if desde > 0 {
                        let tamanho = fs::metadata(&caminho).map_or(0, |m| m.len());
                        if tamanho != desde { return Ok(Resposta::json(412, &json!({ "erro": "fora de ordem", "tamanho": tamanho }))) }
                        let mut arquivo = fs::OpenOptions::new().append(true).open(&caminho)?;
                        arquivo.write_all(&p.corpo)?;
                        if self.banco.is_some() { arquivo.sync_all()? }
                    } else {
                        self.gravar(&caminho, &p.corpo)?;
                    }
                    Ok(Resposta::ok())
                })
            }
            ("midia", "GET" | "HEAD") if midia_valida(nome) => self.ler_midia(&self.raiz.join("midia").join(nome), p.faixa.as_deref()),
            _ => Ok(Resposta::erro(404, "não encontrado")),
        }
    }

    /// Os pedidos que o SQLite atende. `lote` traz de uma vez tudo o que mudou na tela.
    fn no_banco(&self, (b, e): &(Banco, Edicoes), p: &Pedido, recurso: &str, nome: &str) -> Result<Option<Resposta>, Box<dyn std::error::Error + Send + Sync>> {
        Ok(Some(match (recurso, p.metodo.as_str()) {
            ("acervo", "GET" | "HEAD") => Resposta::nova(200, "application/json; charset=utf-8", b.ler_tudo(if espiar(p) { *self.sessao.lock().unwrap() } else { self.nova_sessao() })?),
            ("itens", "PUT" | "DELETE") if !nome_valido(nome) => return Ok(None),
            ("lixeira", "GET") => Resposta::nova(200, "application/json; charset=utf-8", b.lixeira()?),
            ("versoes", "GET") if nome_valido(nome) => Resposta::json(200, &b.versoes(nome)?),
            ("versoes", "POST") if nome_valido(nome) => { b.guardar_versao(nome)?; Resposta::ok() }
            ("preferencias", "PUT") => match serde_json::from_slice(&p.corpo) {
                Ok(p) => { b.guardar_preferencias(&p)?; Resposta::ok() }
                Err(_) => Resposta::erro(400, "formato"),
            },
            ("itens" | "estudos" | "lote", "PUT") | ("itens", "DELETE") => {
                #[derive(serde::Deserialize)]
                struct So { id: String }
                if recurso == "itens" && !(p.metodo == "DELETE" && p.corpo.is_empty()) && !serde_json::from_slice::<So>(&p.corpo).is_ok_and(|v| v.id == nome) { return Ok(Some(Resposta::erro(400, "identidade"))) }
                let tentar = || b.gravar(if p.metodo == "DELETE" { "excluir" } else { recurso }, nome, &p.corpo);
                let mut gravado = tentar()?;
                // Ao fechar a janela, as notas saem junto com o arquivo recém-importado e podem chegar antes dele. Já não há quem as mande de novo.
                for _ in 0..30 {
                    if !matches!(gravado, Gravado::FaltaArquivo(_)) { break }
                    std::thread::sleep(std::time::Duration::from_millis(50));
                    gravado = tentar()?;
                }
                match gravado {
                    Gravado::Sim => Resposta::ok(),
                    Gravado::FaltaArquivo(a) => Resposta::erro(412, &format!("falta o arquivo {a}")),
                }
            }
            ("copia", "POST") => Resposta::json(200, &copia::copiar(b)?),
            ("busca", "POST") => Resposta::json(200, &json!({ "refeitas": b.refazer_busca()? })),
            ("edicao", "GET") => Resposta::json(200, &json!({ "faltam": e.faltam(b)? })),
            ("edicao", "POST") => match e.publicar(b, serde_json::from_slice(&p.corpo)?)? {
                Publicada::Sim(r) => Resposta::json(200, &r),
                Publicada::Faltam(f) => Resposta::json(409, &json!({ "faltam": f })),
            },
            _ => return Ok(None),
        }))
    }
    fn nova_sessao(&self) -> u64 {
        let mut s = self.sessao.lock().unwrap();
        *s = (*s + 1).max(agora_ms());
        *s
    }

    /// Outra janela assumiu, e a que mandou isto pode já ter saído da tela.
    fn resgatar_lote(&self, corpo: &[u8]) -> std::io::Result<bool> {
        let Some(lote) = serde_json::from_slice::<Value>(corpo).ok().filter(lote_valido) else { return Ok(false) };
        let guardar = |quem: &str, v: &Value| self.gravar(&self.raiz.join("resgate").join(format!("{}-{}-{quem}.json", agora_ms(), self.temporarios.fetch_add(1, Ordering::Relaxed))), &serde_json::to_vec(v)?);
        for i in lote["itens"].as_array().into_iter().flatten() { guardar(i["id"].as_str().unwrap_or("item"), i)? }
        if lote["estudos"].is_array() { guardar("estudos", &lote["estudos"])? }
        Ok(true)
    }
    fn versoes_de(&self, id: &str) -> Vec<u64> {
        let mut v: Vec<u64> = fs::read_dir(self.raiz.join("versoes").join(id)).into_iter().flatten().flatten().filter_map(|e| e.file_name().to_string_lossy().strip_suffix(".json")?.parse().ok()).collect();
        v.sort_by(|a, b| b.cmp(a));
        v
    }
    /// Guarda a nota como está no disco, antes de outra tomar o lugar dela.
    fn guardar_versao(&self, id: &str, nova: Option<&Value>) -> std::io::Result<()> {
        let (feitas, agora) = (self.versoes_de(id), agora_ms());
        if nova.is_some() && feitas.first().is_some_and(|q| agora.saturating_sub(*q) < INTERVALO_ENTRE_VERSOES) { return Ok(()) }
        let Ok(dados) = fs::read(self.raiz.join("itens").join(format!("{id}.json"))) else { return Ok(()) };
        let Ok(antes) = serde_json::from_slice::<Value>(&dados) else { return Ok(()) };
        if !eh_pagina(antes["tipo"].as_str().unwrap_or("")) || nova.is_some_and(|n| n["conteudo"] == antes["conteudo"]) { return Ok(()) }
        let pasta = self.raiz.join("versoes").join(id);
        fs::create_dir_all(&pasta)?;
        self.gravar(&pasta.join(format!("{agora}.json")), &dados)?;
        for q in versoes_de_sobra(&feitas) { fs::remove_file(pasta.join(format!("{q}.json")))? }
        Ok(())
    }
    /// Pode ser repetido do começo sem mudar o resultado.
    /// Um lote grande demora, e outro programa pode ter gravado desde a primeira conferência. Por isso cada arquivo é conferido de novo na troca. Devolve as notas que mudaram.
    fn escrever_lote(&self, lote: &Value) -> std::io::Result<Vec<String>> {
        let mut mudadas = vec![];
        let arquivo = |id: &Value| self.raiz.join("itens").join(format!("{}.json", id.as_str().unwrap_or("")));
        for i in lote["itens"].as_array().into_iter().flatten() {
            let id = i["id"].as_str().unwrap_or("");
            let sabia = self.ja_conhecia(id);
            let mut mudou = false;
            let atrasado = self.trocar(id, i, || { mudou = self.mudou_por_fora(id) && self.guardar_de_fora(id, i)?; Ok(()) })?;
            if let Some(dados) = atrasado { mudou |= self.guardar_dados_de_fora(id, &dados, i)? }
            if mudou && sabia { mudadas.push(id.to_string()) }
        }
        for id in lote["apagar"].as_array().into_iter().flatten() {
            let de = arquivo(id);
            if de.exists() { fs::rename(&de, self.raiz.join("lixeira").join(format!("{}-{}.json", agora_ms(), id.as_str().unwrap_or(""))))? }
        }
        if lote["estudos"].is_array() {
            let atrasado = self.trocar(ESTUDOS, &lote["estudos"], || self.guardar_estudos_de_fora(&lote["estudos"]))?;
            if let Some(dados) = atrasado { self.guardar_dados_dos_estudos(&dados, &lote["estudos"])?; }
        }
        Ok(mudadas)
    }
    /// Grava no lugar do arquivo de agora. Quem escreve por cima dele pode ter terminado entre a conferência e a troca: o antigo, ainda aberto, tem esse texto, que é devolvido.
    fn trocar(&self, id: &str, novo: &Value, conferir: impl FnOnce() -> std::io::Result<()>) -> std::io::Result<Option<Vec<u8>>> {
        let caminho = self.arquivo_de(id);
        let antigo = fs::File::open(&caminho).ok();
        let resumo = || antigo.as_ref().and_then(|a| a.metadata().ok()).and_then(|m| Some((m.modified().ok()?, m.len())));
        let mut visto = None;
        let estado = self.gravar_depois_de(&caminho, &serde_json::to_vec(novo)?, || { visto = resumo(); conferir() })?;
        self.reconhecer(id, estado);
        // Um arquivo vazio é de quem ainda está escrevendo.
        if resumo() == visto && !visto.is_some_and(|(_, tamanho)| tamanho == 0) { return Ok(None) }
        std::thread::sleep(std::time::Duration::from_millis(20));
        let mut dados = vec![];
        if let Some(mut a) = antigo.as_ref() { a.read_to_end(&mut dados)?; }
        Ok(Some(dados))
    }
    /// Termina uma gravação que parou no meio. Devolve as notas que outro programa mudou depois da parada.
    fn terminar_lote(&self) -> std::io::Result<Vec<String>> {
        let anotado = self.raiz.join("gravando.json");
        let Ok(dados) = fs::read(&anotado) else { return Ok(vec![]) };
        let mut mudadas = vec![];
        match serde_json::from_slice::<Value>(&dados) {
            // Um registro estragado não pode impedir de abrir nem estragar o que está nos itens. O que ele tem fica no resgate.
            Ok(l) if lote_valido(&l) && ["itens", "apagar", "estudos"].iter().any(|k| l.get(k).is_some()) && l["itens"].as_array().into_iter().flatten().all(|i| i.as_object().cloned().and_then(completar).is_some() && validar::item_serve(&i["conteudo"], i)) && (l["estudos"].is_null() || validar::consertar_estudos(&l["estudos"]).is_some()) => {
                // Entre a parada e agora, outro programa pode ter mudado o que já estava gravado. O texto dele fica no histórico ou, se não for uma nota, no resgate.
                // A hora do arquivo só diz se cabe avisar: quem o trocou pode ter mantido a de antes.
                let desde = fs::metadata(&anotado)?.modified()?;
                for i in l["itens"].as_array().into_iter().flatten() {
                    let id = i["id"].as_str().unwrap_or("");
                    let arquivo = self.raiz.join("itens").join(format!("{id}.json"));
                    let Ok(m) = fs::metadata(&arquivo) else { continue };
                    if self.guardar_de_fora(id, i)? && m.modified()? > desde { mudadas.push(id.to_string()) }
                }
                self.guardar_estudos_de_fora(&l["estudos"])?;
                juntar(&mut mudadas, self.escrever_lote(&l)?);
                fs::remove_file(&anotado)?;
            }
            _ => fs::rename(&anotado, self.raiz.join("resgate").join(format!("{}-gravando.json", agora_ms())))?,
        }
        Ok(mudadas)
    }
    /// O arquivo não é o que o Notas gravou por último, nem um que já esteja guardado.
    fn mudou_por_fora(&self, id: &str) -> bool {
        let estado = estado_de(&self.arquivo_de(id));
        let igual = |m: &Mutex<HashMap<String, Estado>>| m.lock().unwrap_or_else(|e| e.into_inner()).get(id) == estado.as_ref();
        estado.is_some() && !igual(&self.conhecidos) && !igual(&self.ja_guardados)
    }
    /// Depois de reiniciar, ainda não se sabe quem escreveu. O texto é guardado, mas sem avisar.
    fn ja_conhecia(&self, id: &str) -> bool { self.conhecidos.lock().unwrap_or_else(|e| e.into_inner()).contains_key(id) }
    fn arquivo_de(&self, id: &str) -> PathBuf { self.raiz.join("itens").join(format!("{id}.json")) }
    fn anotar_guardado(&self, id: &str, estado: Option<Estado>) {
        if let Some(e) = estado { self.ja_guardados.lock().unwrap_or_else(|e| e.into_inner()).insert(id.into(), e); }
    }
    fn reconhecer(&self, id: &str, estado: Option<Estado>) {
        let mut c = self.conhecidos.lock().unwrap_or_else(|e| e.into_inner());
        match estado { Some(e) => { c.insert(id.into(), e); } None => { c.remove(id); } }
    }
    /// Guarda o que outro programa escreveu, antes de a nota daqui tomar o lugar. Devolve se havia algo diferente.
    fn guardar_de_fora(&self, id: &str, novo: &Value) -> std::io::Result<bool> {
        let estado = estado_de(&self.arquivo_de(id));
        let guardou = self.guardar_dados_de_fora(id, &fs::read(self.arquivo_de(id))?, novo)?;
        if guardou { self.anotar_guardado(id, estado) }
        Ok(guardou)
    }
    /// Uma nota vai para o histórico dela. O resto vai para o resgate.
    fn guardar_dados_de_fora(&self, id: &str, dados: &[u8], novo: &Value) -> std::io::Result<bool> {
        let lido = serde_json::from_slice::<Value>(dados).unwrap_or_default();
        if lido == *novo { return Ok(false) }
        if lido["id"] == id && eh_pagina(lido["tipo"].as_str().unwrap_or("")) && validar::item_serve(&lido["conteudo"], &lido) {
            let pasta = self.raiz.join("versoes").join(id);
            fs::create_dir_all(&pasta)?;
            // Duas versões no mesmo instante teriam o mesmo nome.
            let quando = (agora_ms()..).find(|q| !pasta.join(format!("{q}.json")).exists()).unwrap_or_default();
            self.gravar(&pasta.join(format!("{quando}.json")), dados)?;
        } else { self.gravar(&self.raiz.join("resgate").join(format!("{}-{id}.json", agora_ms())), dados)? }
        Ok(true)
    }
    /// Os espaços não têm histórico. O que outro programa escreveu neles vai para o resgate.
    fn guardar_estudos_de_fora(&self, novos: &Value) -> std::io::Result<()> {
        let caminho = self.raiz.join("estudos.json");
        let estado = estado_de(&caminho);
        if !novos.is_array() || !self.mudou_por_fora(ESTUDOS) { return Ok(()) }
        if self.guardar_dados_dos_estudos(&fs::read(&caminho)?, novos)? { self.anotar_guardado(ESTUDOS, estado) }
        Ok(())
    }
    fn guardar_dados_dos_estudos(&self, dados: &[u8], novos: &Value) -> std::io::Result<bool> {
        if serde_json::from_slice::<Value>(dados).is_ok_and(|v| v == *novos) { return Ok(false) }
        // Dois no mesmo instante teriam o mesmo nome.
        let quando = (agora_ms()..).find(|q| !self.raiz.join("resgate").join(format!("{q}-estudos.json")).exists()).unwrap_or_default();
        self.gravar(&self.raiz.join("resgate").join(format!("{quando}-estudos.json")), dados)?;
        Ok(true)
    }
    /// O que mudou de uma vez é anotado antes. Se o programa parar no meio, o resto é gravado na próxima leitura. Devolve as notas que outro programa tinha mudado.
    fn gravar_lote(&self, lote: &Value) -> std::io::Result<Vec<String>> {
        self.terminar_lote()?;
        let mut mudadas = vec![];
        for i in lote["itens"].as_array().into_iter().flatten() {
            let id = i["id"].as_str().unwrap_or("");
            let estado = estado_de(&self.raiz.join("itens").join(format!("{id}.json")));
            let mudou = estado.is_some() && self.conhecidos.lock().unwrap_or_else(|e| e.into_inner()).get(id) != estado.as_ref();
            if mudou && self.guardar_de_fora(id, i)? { if self.ja_conhecia(id) { mudadas.push(id.to_string()) } } else { self.guardar_versao(id, Some(i))? }
        }
        self.guardar_estudos_de_fora(&lote["estudos"])?;
        let anotado = self.raiz.join("gravando.json");
        self.gravar(&anotado, &serde_json::to_vec(lote)?)?;
        juntar(&mut mudadas, self.escrever_lote(lote)?);
        fs::remove_file(&anotado)?;
        Ok(mudadas)
    }

    fn ler_tudo(&self, espiar: bool) -> std::io::Result<Resposta> {
        let de_fora = if espiar { vec![] } else { self.em_fila(&self.raiz.join("gravando.json"), || self.terminar_lote())? };
        let (mut itens, mut ilegiveis) = (Vec::new(), Vec::new());
        let mut arquivos = fs::read_dir(self.raiz.join("itens"))?.map(|e| Ok(e?.file_name().to_string_lossy().into_owned())).collect::<std::io::Result<Vec<_>>>()?;
        arquivos.sort();
        for arquivo in arquivos {
            let Some(id) = arquivo.strip_suffix(".json") else { continue };
            // O estado é visto antes da leitura: uma mudança no meio dela ainda será percebida.
            let estado = estado_de(&self.raiz.join("itens").join(&arquivo));
            let lido = fs::read(self.raiz.join("itens").join(&arquivo)).ok().and_then(|b| serde_json::from_slice::<Map<String, Value>>(&b).ok());
            match lido.and_then(completar) { Some(item) if item["id"] == id && validar::item_serve(&item["conteudo"], &item) => {
                if let (false, Some(e)) = (espiar, estado) { self.conhecidos.lock().unwrap_or_else(|e| e.into_inner()).insert(id.into(), e); }
                itens.push(item)
            } _ => ilegiveis.push(arquivo) }
        }
        let sessao = if espiar { *self.sessao.lock().unwrap() } else { self.nova_sessao() };
        let caminho = self.raiz.join("estudos.json");
        // Como nos itens, o estado é visto antes da leitura.
        let estado = estado_de(&caminho);
        let lidos = fs::read(&caminho).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).and_then(|v| validar::consertar_estudos(&v));
        // As notas continuam inteiras; perde-se só o que estava estragado. O arquivo ruim fica guardado.
        if !lidos.as_ref().is_some_and(|(_, inteira)| *inteira) {
            if !espiar { let _ = fs::copy(&caminho, self.raiz.join("resgate").join(format!("{}-estudos-ilegivel.json", agora_ms()))); }
            ilegiveis.push("estudos.json".into());
        }
        if !espiar { self.reconhecer(ESTUDOS, estado) }
        let estudos = lidos.map(|(lista, _)| lista).unwrap_or_else(|| {
            let texto = |v: &Value| v.as_str().unwrap_or("").to_string();
            espacos_recuperados(&itens.iter().map(|i| (texto(&i["id"]), texto(&i["tipo"]), i["em"].clone())).collect::<Vec<_>>())
        });
        let (primeiro, inicios) = primeiro_e_inicios(&estudos);
        for i in &mut itens {
            if sem_lugar(i["id"].as_str().unwrap_or(""), i["tipo"].as_str().unwrap_or(""), &i["em"], &inicios) { i["em"] = json!({ &primeiro: "" }) }
        }
        let preferencias = fs::read(self.raiz.join("preferencias.json")).ok().and_then(|p| serde_json::from_slice::<BTreeMap<String, String>>(&p).ok());
        Ok(Resposta::json(200, &json!({ "sessao": sessao, "itens": itens, "ilegiveis": ilegiveis, "deFora": de_fora, "estudos": estudos, "preferencias": preferencias })))
    }

    fn ler_midia(&self, caminho: &Path, faixa: Option<&str>) -> std::io::Result<Resposta> {
        let Ok(mut arquivo) = fs::File::open(caminho) else { return Ok(Resposta::erro(404, "ausente")) };
        let (tamanho, tipo) = (arquivo.metadata()?.len(), tipo_de(&caminho.to_string_lossy()));
        let pedida = faixa.and_then(|f| f.strip_prefix("bytes=")).and_then(|f| f.split_once('-')).filter(|(a, b)| !(a.is_empty() && b.is_empty()));
        let (inicio, fim, codigo) = match pedida {
            None => (0, tamanho, 200),
            Some((a, b)) => {
                let inicio = a.parse::<u64>().unwrap_or_else(|_| tamanho.saturating_sub(b.parse().unwrap_or(0)));
                let fim = if a.is_empty() { tamanho } else { b.parse::<u64>().map_or(tamanho, |b| (b + 1).min(tamanho)) };
                if inicio >= fim {
                    let mut r = Resposta::erro(416, "faixa");
                    r.extras.push(("content-range", format!("bytes */{tamanho}")));
                    return Ok(r);
                }
                (inicio, fim, 206)
            }
        };
        let mut dados = Vec::with_capacity((fim - inicio) as usize);
        arquivo.seek(SeekFrom::Start(inicio))?;
        arquivo.take(fim - inicio).read_to_end(&mut dados)?;
        let mut r = Resposta::nova(codigo, tipo, dados);
        r.extras.push(("accept-ranges", "bytes".into()));
        if codigo == 206 { r.extras.push(("content-range", format!("bytes {inicio}-{}/{tamanho}", fim - 1))); }
        Ok(r)
    }
}

#[cfg(test)]
mod testes {
    use super::*;
    #[test]
    fn a_hora_sai_como_a_da_tela() {
        for (ms, certa) in [(0, "1970-01-01T00:00:00.000Z"), (951_782_400_123, "2000-02-29T00:00:00.123Z"), (1_798_675_199_999, "2026-12-30T23:59:59.999Z"), (1_798_761_600_000, "2027-01-01T00:00:00.000Z"), (4_107_542_400_000, "2100-03-01T00:00:00.000Z")] { assert_eq!(hora_iso(ms), certa) }
    }
}
