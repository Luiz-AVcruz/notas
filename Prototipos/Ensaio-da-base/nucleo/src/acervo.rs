//! Os pedidos da página. Sozinho, guarda o acervo em arquivos, como o `servidor.ts` do protótipo. Com `com_banco`, guarda no SQLite.
use crate::{banco::{Banco, Gravado}, copia, edicao::{Edicoes, Publicada}};
use serde_json::{Map, Value, json};
use std::collections::HashMap;
use std::fs;
use std::io::{Read, Seek, SeekFrom, Write};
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
    /// Pedidos para o mesmo arquivo são atendidos um de cada vez.
    filas: Mutex<HashMap<PathBuf, Arc<Mutex<()>>>>,
    temporarios: AtomicU64,
    banco: Option<(Banco, Edicoes)>,
}

pub fn agora_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}
fn nome_valido(nome: &str) -> bool {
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
        _ => "application/octet-stream",
    }
}
pub fn midia_valida(nome: &str) -> bool {
    let Some((base, extensao)) = nome.rsplit_once('.') else { return false };
    nome_valido(base) && !["html", "js", "mjs", "css", "json", "svg", "woff2"].contains(&extensao) && tipo_de(nome) != "application/octet-stream"
}

impl Acervo {
    /// `exemplo` é copiado quando o acervo ainda não existe.
    pub fn abrir(raiz: PathBuf, pagina: PathBuf, fontes: PathBuf, exemplo: Option<&Path>) -> std::io::Result<Self> {
        for pasta in ["itens", "midia", "lixeira", "resgate"] {
            fs::create_dir_all(raiz.join(pasta))?;
        }
        if let (false, Some(exemplo)) = (raiz.join("estudos.json").exists(), exemplo) {
            for pasta in ["itens", "midia"] {
                for entrada in fs::read_dir(exemplo.join(pasta))? {
                    let entrada = entrada?;
                    fs::copy(entrada.path(), raiz.join(pasta).join(entrada.file_name()))?;
                }
            }
            fs::copy(exemplo.join("estudos.json"), raiz.join("estudos.json"))?;
        }
        Ok(Self { raiz, pagina, fontes, sessao: Mutex::new(0), filas: Mutex::default(), temporarios: AtomicU64::new(0), banco: None })
    }
    /// Passa a guardar tudo no SQLite, a começar pelo que já existe em arquivos.
    pub fn com_banco(mut self) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        // A aparência das páginas soltas é a da própria tela, com o pouco que muda fora do aplicativo.
        let mut css = fs::read_dir(self.pagina.join("assets")).into_iter().flatten().flatten().map(|e| e.path()).find(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("index-") && n.ends_with(".css"))).map(fs::read).transpose()?.unwrap_or_default();
        css.extend_from_slice(b"\nhtml,body{height:auto;overflow:auto;user-select:text}.folha{margin:32px auto;transform:none}.som{height:56px;display:flex;align-items:center}.som audio{width:100%;height:40px}a.vinculo,a.etiqueta{text-decoration-thickness:1px}\n");
        self.banco = Some((Banco::abrir(&self.raiz)?, Edicoes::nova(&self.raiz, css)));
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
    fn gravar(&self, destino: &Path, dados: &[u8]) -> std::io::Result<()> {
        let n = self.temporarios.fetch_add(1, Ordering::Relaxed);
        let temporario = destino.with_extension(format!("{}.{n}.tmp", std::process::id()));
        let trocar = || {
            fs::write(&temporario, dados)?;
            // No acervo em SQLite, o arquivo está mesmo no disco antes de alguma nota poder citá-lo.
            if self.banco.is_some() { fs::File::open(&temporario)?.sync_all()? }
            fs::rename(&temporario, destino)
        };
        // Com o disco cheio, a sobra da tentativa só pioraria a falta de espaço.
        if let Err(e) = trocar() { let _ = fs::remove_file(&temporario); return Err(e) }
        if let (Some(_), Some(pasta)) = (&self.banco, destino.parent()) { fs::File::open(pasta)?.sync_all()? }
        Ok(())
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
        // Um cabeçalho próprio impede que outra página aberta no navegador grave aqui.
        if escrita && p.x_notas.is_none() {
            return Ok(Resposta::erro(403, "recusado"));
        }
        if recurso == "resgate" && p.metodo == "PUT" {
            let quem = if nome_valido(nome) { nome } else { "estudos" };
            self.gravar(&self.raiz.join("resgate").join(format!("{}-{quem}.json", agora_ms())), &p.corpo)?;
            return Ok(Resposta::ok());
        }
        if escrita && !["midia", "copia", "edicao", "busca"].contains(&recurso) {
            let janela = p.x_notas.as_deref().and_then(|v| v.parse::<u64>().ok());
            let mut sessao = self.sessao.lock().unwrap();
            match janela {
                Some(j) if j >= *sessao => *sessao = j,
                _ => return Ok(Resposta::erro(409, "outra janela")),
            }
        }
        if let Some(b) = &self.banco && let Some(r) = self.no_banco(b, p, recurso, nome).map_err(std::io::Error::other)? { return Ok(r) }
        match (recurso, p.metodo.as_str()) {
            ("acervo", "GET" | "HEAD") => self.ler_tudo(),
            ("estudos", "PUT") => {
                if !serde_json::from_slice::<Value>(&p.corpo).is_ok_and(|v| v.is_array()) {
                    return Ok(Resposta::erro(400, "formato"));
                }
                let destino = self.raiz.join("estudos.json");
                self.em_fila(&destino, || self.gravar(&destino, &p.corpo))?;
                Ok(Resposta::ok())
            }
            ("itens", "PUT") if nome_valido(nome) => {
                #[derive(serde::Deserialize)]
                struct So { id: String } // confere a identidade sem montar a nota inteira na memória
                if !serde_json::from_slice::<So>(&p.corpo).is_ok_and(|v| v.id == nome) {
                    return Ok(Resposta::erro(400, "identidade"));
                }
                let destino = self.raiz.join("itens").join(format!("{nome}.json"));
                self.em_fila(&destino, || self.gravar(&destino, &p.corpo))?;
                Ok(Resposta::ok())
            }
            ("itens", "DELETE") if nome_valido(nome) => {
                let destino = self.raiz.join("itens").join(format!("{nome}.json"));
                self.em_fila(&destino, || {
                    if destino.exists() { fs::rename(&destino, self.raiz.join("lixeira").join(format!("{}-{nome}.json", agora_ms()))) } else { Ok(()) }
                })?;
                Ok(Resposta::ok())
            }
            ("midia", "PUT") if midia_valida(nome) => {
                let caminho = self.raiz.join("midia").join(nome);
                let desde = p.consulta.split('&').find_map(|c| c.strip_prefix("desde=")).and_then(|v| v.parse::<u64>().ok()).unwrap_or(0);
                self.em_fila(&caminho, || {
                    // Pedaço de uma gravação em andamento: entra no fim, se for mesmo a continuação do que já está aqui.
                    if desde > 0 {
                        if fs::metadata(&caminho).map_or(0, |m| m.len()) != desde {
                            return Ok(Resposta::erro(412, "fora de ordem"));
                        }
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
            ("acervo", "GET" | "HEAD") => Resposta::nova(200, "application/json; charset=utf-8", b.ler_tudo(self.nova_sessao())?),
            ("itens", "PUT" | "DELETE") if !nome_valido(nome) => return Ok(None),
            ("itens" | "estudos" | "lote", "PUT") | ("itens", "DELETE") => {
                #[derive(serde::Deserialize)]
                struct So { id: String }
                if recurso == "itens" && p.metodo == "PUT" && !serde_json::from_slice::<So>(&p.corpo).is_ok_and(|v| v.id == nome) { return Ok(Some(Resposta::erro(400, "identidade"))) }
                match b.gravar(recurso, nome, if p.metodo == "DELETE" { b"" } else { &p.corpo })? {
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

    fn ler_tudo(&self) -> std::io::Result<Resposta> {
        let (mut itens, mut ilegiveis) = (Vec::new(), Vec::new());
        for entrada in fs::read_dir(self.raiz.join("itens"))? {
            let arquivo = entrada?.file_name().to_string_lossy().into_owned();
            let Some(id) = arquivo.strip_suffix(".json") else { continue };
            let lido = fs::read(self.raiz.join("itens").join(&arquivo)).ok().and_then(|b| serde_json::from_slice::<Map<String, Value>>(&b).ok());
            match lido {
                Some(mut item) if item.get("id").and_then(Value::as_str) == Some(id) && matches!(item.get("tipo").and_then(Value::as_str), Some("nota" | "audio" | "imagem")) => {
                    for campo in ["criado", "alterado", "titulo"] {
                        if !item.get(campo).is_some_and(Value::is_string) { item.insert(campo.into(), json!("")); }
                    }
                    item.entry("conteudo").or_insert_with(|| json!({}));
                    itens.push(Value::Object(item));
                }
                _ => ilegiveis.push(arquivo),
            }
        }
        let sessao = self.nova_sessao();
        let caminho = self.raiz.join("estudos.json");
        let estudos = fs::read(&caminho).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).filter(|v| v.as_array().is_some_and(|a| !a.is_empty()));
        let estudos = estudos.unwrap_or_else(|| {
            // As notas continuam inteiras; perde-se só o que estava aberto em cada estudo. O arquivo ruim fica guardado.
            let _ = fs::copy(&caminho, self.raiz.join("resgate").join(format!("{}-estudos-ilegivel.json", agora_ms())));
            ilegiveis.push("estudos.json".into());
            let primeira: Vec<&Value> = itens.iter().filter(|i| i["tipo"] == "nota").take(1).map(|i| &i["id"]).collect();
            json!([{ "id": "recuperado", "nome": "Estudo", "proximo": "", "alterado": "", "abertas": primeira, "ativa": 0, "rolagem": {} }])
        });
        Ok(Resposta::json(200, &json!({ "sessao": sessao, "itens": itens, "ilegiveis": ilegiveis, "estudos": estudos })))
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
