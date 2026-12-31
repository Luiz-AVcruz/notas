//! A cópia de segurança: um arquivo só, com o banco, os áudios e as imagens, conferido depois de pronto.
use crate::banco::{Banco, R};
use crate::edicao::{hexa, recuperar_midias, resumir, resumo};
use rusqlite::Connection;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::Path;
use std::sync::Mutex;

const LEIA_ME: &str = include_str!("../../recuperar/LEIA-ME.txt");
const REFAZER: &str = include_str!("../../recuperar/refazer.py");

/// Calcula o resumo enquanto o arquivo passa.
struct Passando<L> { de: L, h: Sha256 }
impl<L: Read> Read for Passando<L> {
    fn read(&mut self, b: &mut [u8]) -> io::Result<usize> { let n = self.de.read(b)?; self.h.update(&b[..n]); Ok(n) }
}

/// As cópias usam os mesmos arquivos provisórios, então uma espera a outra terminar.
static VEZ: Mutex<()> = Mutex::new(());
pub fn copiar(b: &Banco) -> R<Value> {
    let _vez = VEZ.lock().unwrap_or_else(|e| e.into_inner());
    let recuperadas = recuperar_midias(b)?;
    let pasta = b.raiz.join("copias");
    fs::create_dir_all(&pasta)?;
    let c = b.leitura()?;
    let quando: String = c.query_row("SELECT strftime('%Y-%m-%d %Hh%Mm%S', 'now', 'localtime')", [], |r| r.get(0))?;
    let (instantaneo, temporaria, mut pronta) = (pasta.join(".preparando.db"), pasta.join(".preparando.tar.zst"), pasta.join(format!("Notas {quando}.tar.zst")));
    // Duas no mesmo segundo ficam as duas.
    for n in 2.. { if !pronta.exists() { break } pronta = pasta.join(format!("Notas {quando} {n}.tar.zst")) }
    let _ = fs::remove_file(&instantaneo);
    // O próprio SQLite copia o acervo de um instante, com o Notas aberto e gravando. Os áudios que ele cita já estavam no disco antes.
    c.execute("VACUUM INTO ?1", [instantaneo.to_str().ok_or("caminho")?])?;
    let r = empacotar(&b.raiz, &instantaneo, &temporaria);
    let _ = fs::remove_file(&instantaneo);
    if r.is_err() { let _ = fs::remove_file(&temporaria); }
    let (resumos, ausentes) = r?;
    fs::rename(&temporaria, &pronta)?;
    File::open(&pasta)?.sync_all()?;
    Ok(json!({ "arquivo": pronta.strip_prefix(&b.raiz)?.to_string_lossy(), "tamanho": fs::metadata(&pronta)?.len(), "midias": resumos.keys().filter(|k| k.starts_with("midia/")).count(), "ausentes": ausentes, "recuperadas": recuperadas }))
}

fn empacotar(raiz: &Path, instantaneo: &Path, saida: &Path) -> R<(BTreeMap<String, String>, Vec<String>)> {
    let midias: Vec<String> = {
        let s = Connection::open(instantaneo)?;
        let estado: String = s.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
        if estado != "ok" { return Err(format!("o banco não passou na conferência: {estado}").into()) }
        // Inclui a lixeira.
        s.prepare("SELECT DISTINCT arquivo FROM itens WHERE arquivo IS NOT NULL ORDER BY arquivo")?.query_map([], |r| r.get(0))?.collect::<Result<Vec<String>, _>>()?
            .into_iter().filter(|a| crate::acervo::midia_valida(a)).collect()
    };
    let (mut resumos, mut ausentes) = (BTreeMap::new(), vec![]);
    let mut pacote = tar::Builder::new(zstd::Encoder::new(File::create(saida)?, 3)?);
    let cabecalho = |tamanho: u64, mudado: u64| { let mut h = tar::Header::new_gnu(); h.set_size(tamanho); h.set_mode(0o644); h.set_mtime(mudado); h };
    let segundos = |m: &fs::Metadata| m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_secs());
    let hoje = segundos(&fs::metadata(instantaneo)?);
    for (nome, dados) in [("LEIA-ME.txt", LEIA_ME), ("refazer.py", REFAZER)] {
        pacote.append_data(&mut cabecalho(dados.len() as u64, hoje), format!("Notas/{nome}"), dados.as_bytes())?;
        resumos.insert(nome.to_string(), resumo(dados.as_bytes()));
    }
    for (nome, caminho) in std::iter::once(("notas.db".to_string(), instantaneo.to_path_buf())).chain(midias.iter().map(|m| (format!("midia/{m}"), raiz.join("midia").join(m)))) {
        let Ok(arquivo) = File::open(&caminho) else { ausentes.push(nome); continue };
        let m = arquivo.metadata()?;
        let mut p = Passando { de: arquivo.take(m.len()), h: Sha256::new() };
        pacote.append_data(&mut cabecalho(m.len(), segundos(&m)), format!("Notas/{nome}"), &mut p)?;
        resumos.insert(nome, hexa(p.h));
    }
    let lista = resumos.iter().fold(String::new(), |mut s, (n, h)| { let _ = writeln!(s, "{h}  {n}"); s });
    pacote.append_data(&mut cabecalho(lista.len() as u64, hoje), "Notas/conferir.sha256", lista.as_bytes())?;
    pacote.into_inner()?.finish()?.sync_all()?;
    // Lê a cópia pronta do começo ao fim. Só então ela ganha o nome definitivo.
    let mut lidos = BTreeMap::new();
    for e in tar::Archive::new(zstd::Decoder::new(File::open(saida)?)?).entries()? {
        let mut e = e?;
        let nome = e.path()?.strip_prefix("Notas")?.to_string_lossy().into_owned();
        let lido = resumir(&mut e)?;
        lidos.insert(nome, lido);
    }
    lidos.remove("conferir.sha256");
    if lidos != resumos { return Err("a cópia não ficou igual ao original".into()) }
    Ok((resumos, ausentes))
}
