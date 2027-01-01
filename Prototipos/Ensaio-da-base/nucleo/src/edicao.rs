//! A pasta de páginas que abre sem o Notas. Cada edição é montada à parte e assume o lugar da anterior de uma vez.
//! O que alguém mudar ou puser na pasta por fora nunca é apagado sem antes ganhar uma cópia.
use crate::banco::{Banco, R, linha_em_json};
use rusqlite::Connection;
use rustix::fs::{CWD, RenameFlags, renameat_with, syncfs};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::fmt::Write as _;
use std::fs;
use std::io;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use unicode_normalization::UnicodeNormalization;

pub const PASTA: &str = "Páginas";
pub const POR_FORA: &str = "Alteradas por fora";
const ANTERIOR: &str = "edicao-anterior";
const NOVA: &str = "edicao-nova";
const REGISTRO: &str = "aparencia/edicao.json";
const INDICE: &str = "Índice.html";
/// Fica na edição que saiu: o que havia de diferente nela e já foi guardado ou levado adiante.
const TRATADAS: &str = "aparencia/tratadas.json";
type Tratadas = BTreeMap<String, (u64, i64)>;
/// A chave de um arquivo entre os tratados. O nome pode não ser um texto válido.
fn chave(rel: &Path) -> String { rel.to_string_lossy().into_owned() }

/// Como o Notas deixou um arquivo da pasta. Tamanho e hora dizem se alguém mexeu; o resumo tira a dúvida.
#[derive(Serialize, Deserialize, Clone)]
struct Marca {
    #[serde(default, skip_serializing_if = "Option::is_none")] id: Option<String>,
    /// De que versões a página foi feita.
    #[serde(default, skip_serializing_if = "Option::is_none")] de: Option<String>,
    tamanho: u64,
    mexido: i64,
    sha256: String,
    /// Como estava o áudio ou a imagem do acervo quando esta cópia foi feita.
    #[serde(default, skip_serializing_if = "Option::is_none")] original: Option<(u64, i64)>,
}
#[derive(Serialize, Deserialize, Default)]
struct Registro { formato: u32, quando: String, arquivos: BTreeMap<String, Marca> }

/// Uma página que a tela acabou de desenhar. `de` é o que o núcleo informou ao pedir por ela.
#[derive(Deserialize)]
pub struct Pagina { id: String, de: String, html: String }
pub enum Publicada { Sim(Value), Faltam(Vec<Falta>) }
#[derive(Serialize, PartialEq, Eq, PartialOrd, Ord)]
pub struct Falta { id: String, de: String }

pub fn hexa(h: Sha256) -> String { h.finalize().iter().fold(String::new(), |mut s, b| { let _ = write!(s, "{b:02x}"); s }) }
pub fn resumo(dados: &[u8]) -> String { hexa(Sha256::new_with_prefix(dados)) }
pub fn resumir(mut de: impl io::Read) -> io::Result<String> {
    let (mut h, mut b) = (Sha256::new(), vec![0; 1 << 16]);
    loop { match de.read(&mut b)? { 0 => return Ok(hexa(h)), n => h.update(&b[..n]) } }
}
fn resumo_do_arquivo(a: &Path) -> io::Result<String> { resumir(fs::File::open(a)?) }
/// A hora é a da última mudança no arquivo, que programa nenhum consegue escolher.
fn mexido(a: &Path) -> io::Result<(u64, i64)> { let m = fs::symlink_metadata(a)?; Ok((m.len(), m.ctime() * 1_000_000_000 + m.ctime_nsec())) }

/// O título e o código. Com o código, títulos iguais ou que só mudam em sinais e maiúsculas nunca disputam o mesmo arquivo.
pub fn nome_de(titulo: &str, id: &str, extensao: &str) -> String {
    let limpo: String = titulo.nfc().map(|c| if c.is_control() || "/\\:*?\"<>|#%".contains(c) { '-' } else { c }).collect();
    let limpo = limpo.trim_matches(|c: char| c.is_whitespace() || c == '.' || c == '~');
    let mut curto = String::new();
    for c in limpo.chars() { if curto.len() + c.len_utf8() > 150 { break } curto.push(c) }
    let curto = curto.trim_end();
    format!("{} ({id}).{extensao}", if curto.is_empty() { "Sem título" } else { curto })
}
fn endereco(nome: &str) -> String {
    nome.bytes().fold(String::new(), |mut s, b| { if b.is_ascii_alphanumeric() || b"-_.~/()".contains(&b) { s.push(b as char) } else { let _ = write!(s, "%{b:02X}"); } s })
}
fn texto(s: &str) -> String { s.replace('&', "&amp;").replace('<', "&lt;").replace('"', "&quot;") }

/// Os arquivos de uma pasta, com o caminho a partir dela. Pastas vazias também contam.
fn dentro(pasta: &Path) -> io::Result<Vec<PathBuf>> {
    fn andar(raiz: &Path, sub: &Path, saida: &mut Vec<PathBuf>) -> io::Result<()> {
        let antes = saida.len();
        for e in fs::read_dir(raiz.join(sub))? {
            let e = e?;
            let rel = sub.join(e.file_name());
            if e.file_type()?.is_dir() { andar(raiz, &rel, saida)? } else { saida.push(rel) }
        }
        if saida.len() == antes && !sub.as_os_str().is_empty() { saida.push(sub.into()) }
        Ok(())
    }
    let mut saida = vec![];
    if pasta.exists() { andar(pasta, Path::new(""), &mut saida)? }
    Ok(saida)
}
/// Copia sem duplicar os dados quando o disco permite. Mexer na cópia não muda o original.
fn levar(de: &Path, para: &Path) -> io::Result<()> {
    if let Some(p) = para.parent() { fs::create_dir_all(p)? }
    let m = fs::symlink_metadata(de)?;
    if m.is_dir() { return fs::create_dir_all(para) }
    if m.is_symlink() { return std::os::unix::fs::symlink(fs::read_link(de)?, para) }
    fs::copy(de, para)?;
    fs::File::options().write(true).open(para).and_then(|f| f.set_modified(m.modified()?)).or(Ok(()))
}

/// Leva e anota como o arquivo estava, desde que ninguém tenha mexido nele no meio da cópia.
fn levar_anotando(de: &Path, para: &Path, rel: &Path, tratadas: &mut Tratadas) -> io::Result<()> {
    let antes = mexido(&de.join(rel))?;
    levar(&de.join(rel), &para.join(rel))?;
    if mexido(&de.join(rel))? == antes { tratadas.insert(chave(rel), antes); }
    Ok(())
}

/// O que há na pasta, comparado com o que o Notas deixou nela.
#[derive(Default)]
struct Conferida { intactas: HashSet<String>, alteradas: Vec<PathBuf>, alheias: Vec<PathBuf> }
fn conferir(pasta: &Path, r: &Registro) -> io::Result<Conferida> {
    let mut c = Conferida::default();
    for rel in dentro(pasta)? {
        if rel == Path::new(REGISTRO) || rel == Path::new(TRATADAS) { continue }
        let Some((nome, marca)) = rel.to_str().and_then(|n| r.arquivos.get_key_value(n)) else { c.alheias.push(rel); continue };
        let a = pasta.join(&rel);
        let igual = fs::symlink_metadata(&a)?.is_file() && (mexido(&a)? == (marca.tamanho, marca.mexido) || resumo_do_arquivo(&a).is_ok_and(|h| h == marca.sha256));
        if igual { c.intactas.insert(nome.clone()); } else { c.alteradas.push(rel) }
    }
    Ok(c)
}
fn registro_de(pasta: &Path) -> Option<Registro> { serde_json::from_slice::<Registro>(&fs::read(pasta.join(REGISTRO)).ok()?).ok().filter(|r| r.formato == 1) }

/// Um áudio ou uma imagem que sumiu do acervo volta da cópia que está nas páginas, se ela continua inteira.
/// Sem isto, duas publicações depois da perda não sobraria nenhuma. Devolve os nomes do que voltou.
pub fn recuperar_midias(b: &Banco) -> R<Vec<String>> {
    let midia = b.raiz.join("midia");
    let faltam: Vec<(String, String)> = b.leitura()?.prepare("SELECT id, arquivo FROM itens WHERE arquivo IS NOT NULL")?.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<Result<Vec<(String, String)>, _>>()?.into_iter().filter(|(_, a)| crate::acervo::midia_valida(a) && !midia.join(a).exists()).collect();
    let mut voltaram = vec![];
    if faltam.is_empty() { return Ok(voltaram) }
    for pasta in [PASTA, ANTERIOR].map(|p| b.raiz.join(p)) {
        let Some(r) = registro_de(&pasta) else { continue };
        for (id, arquivo) in &faltam {
            let destino = midia.join(arquivo);
            if destino.exists() { continue }
            for (nome, _) in r.arquivos.iter().filter(|(_, m)| m.id.as_ref() == Some(id) && m.de.is_none()) {
                let provisorio = midia.join(format!("{arquivo}.volta.tmp"));
                if fs::copy(pasta.join(nome), &provisorio).is_ok() && resumo_do_arquivo(&provisorio)? == r.arquivos[nome].sha256 {
                    fs::File::open(&provisorio)?.sync_all()?;
                    fs::rename(&provisorio, &destino)?;
                    fs::File::open(&midia)?.sync_all()?;
                    voltaram.push(arquivo.clone());
                    break;
                }
                let _ = fs::remove_file(&provisorio);
            }
        }
    }
    Ok(voltaram)
}

struct Ficha { n: i64, id: String, tipo: String, titulo: String, versao: i64, arquivo: Option<String> }
/// O acervo num instante: o que existe, como cada arquivo se chama e de que cada página é feita.
struct Instante { fichas: Vec<Ficha>, nomes: HashMap<String, String>, feitas_de: HashMap<String, String> }
fn instante(c: &Connection, aparencia: &str) -> R<Instante> {
    let fichas: Vec<Ficha> = c.prepare("SELECT n, id, tipo, titulo, versao, arquivo FROM itens WHERE apagado IS NULL ORDER BY n")?
        .query_map([], |r| Ok(Ficha { n: r.get(0)?, id: r.get(1)?, tipo: r.get(2)?, titulo: r.get(3)?, versao: r.get(4)?, arquivo: r.get(5)? }))?.collect::<Result<_, _>>()?;
    // Um vídeo e um quadro não têm página nem arquivo aqui. Os dados deles vão no índice.
    let nomes: HashMap<String, String> = fichas.iter().filter(|f| f.tipo == "nota" || f.arquivo.is_some()).map(|f| {
        let extensao = f.arquivo.as_deref().and_then(|a| a.rsplit_once('.')).map_or("html", |(_, e)| e);
        let nome = nome_de(&f.titulo, &f.id, if f.tipo == "nota" { "html" } else { extensao });
        (f.id.clone(), match f.tipo.as_str() { "nota" => nome, "audio" => format!("audio/{nome}"), "pdf" => format!("pdfs/{nome}"), _ => format!("imagens/{nome}") })
    }).collect();
    let mut usos: HashMap<i64, Vec<(String, bool)>> = HashMap::new();
    let mut q = c.prepare("SELECT quem, usa, como FROM usos")?;
    let mut linhas = q.query([])?;
    while let Some(l) = linhas.next()? { usos.entry(l.get(0)?).or_default().push((l.get(1)?, l.get_ref(2)?.as_str()? == "incorpora")) }
    let por_id: HashMap<&str, &Ficha> = fichas.iter().map(|f| (f.id.as_str(), f)).collect();
    let feitas_de = fichas.iter().filter(|f| f.tipo == "nota").map(|f| {
        // A página muda com a nota, com as que ela incorpora, mesmo por dentro de outra, e com o nome do que ela cita.
        let (mut partes, mut vistas, mut fila) = (BTreeSet::new(), HashSet::from([f.id.as_str()]), vec![f]);
        while let Some(x) = fila.pop() {
            partes.insert(format!("{} {}", x.id, x.versao));
            for (usa, incorpora) in usos.get(&x.n).into_iter().flatten() {
                partes.insert(format!("{usa} {}", nomes.get(usa).map_or("", String::as_str)));
                if let Some(y) = por_id.get(usa.as_str()) && *incorpora && y.tipo == "nota" && vistas.insert(&y.id) { fila.push(y) }
            }
        }
        (f.id.clone(), resumo(format!("{aparencia}\n{}", partes.into_iter().collect::<Vec<_>>().join("\n")).as_bytes())[..24].to_string())
    }).collect();
    Ok(Instante { fichas, nomes, feitas_de })
}

pub struct Edicoes { raiz: PathBuf, css: Vec<u8>, aparencia: String, vez: Mutex<()> }
impl Edicoes {
    pub fn nova(raiz: &Path, css: Vec<u8>) -> Self { Self { raiz: raiz.into(), aparencia: resumo(&css), css, vez: Mutex::new(()) } }

    /// As páginas que a tela precisa desenhar: as que mudaram, as que faltam e as que alguém alterou.
    pub fn faltam(&self, b: &Banco) -> R<Vec<Falta>> {
        let _vez = self.vez.lock().unwrap_or_else(|e| e.into_inner());
        let (c, atual) = (b.leitura()?, self.raiz.join(PASTA));
        let (agora, r) = (instante(&c, &self.aparencia)?, registro_de(&atual).unwrap_or_default());
        Ok(self.o_que_falta(&agora, &r, &conferir(&atual, &r)?, &HashMap::new()))
    }
    fn o_que_falta(&self, agora: &Instante, r: &Registro, c: &Conferida, novas: &HashMap<&str, &Pagina>) -> Vec<Falta> {
        let mut v: Vec<Falta> = agora.feitas_de.iter().filter(|(id, de)| {
            let nome = &agora.nomes[*id];
            !novas.get(id.as_str()).is_some_and(|p| p.de == **de) && !(c.intactas.contains(nome) && r.arquivos[nome].de.as_ref() == Some(de))
        }).map(|(id, de)| Falta { id: id.clone(), de: de.clone() }).collect();
        v.sort();
        v
    }

    /// Guarda à parte o que foi mudado por fora numa edição que vai sair, e só então a apaga.
    fn aposentar(&self, pasta: &Path, quando: &str, guardadas: &mut Vec<String>) -> R<()> {
        if !pasta.exists() { return Ok(()) }
        let registro = registro_de(pasta);
        // A edição nova incompleta é nossa.
        if registro.is_none() && pasta.ends_with(NOVA) { return Ok(fs::remove_dir_all(pasta)?) }
        let mut tratadas: Tratadas = fs::read(pasta.join(TRATADAS)).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        // Alguém pode mexer num arquivo enquanto ele é copiado. Só se apaga depois de uma conferência em que nada falta.
        for _ in 0..5 {
            let suspeitas = match &registro {
                Some(r) => { let c = conferir(pasta, r)?; c.alteradas.into_iter().chain(c.alheias).collect() }
                // Sem o registro não dá para saber o que mudou, então fica guardada inteira.
                None => dentro(pasta)?,
            };
            // Só interessa o que alguém mudou depois que esta edição saiu. O resto já foi guardado ou está na atual.
            let atual = self.raiz.join(PASTA);
            let perdidas: Vec<PathBuf> = suspeitas.into_iter().filter(|rel| {
                let tratada = tratadas.get(&chave(rel));
                !(tratada.is_some() && tratada == mexido(&pasta.join(rel)).ok().as_ref()) && (registro.is_none() || !igual(&pasta.join(rel), &atual.join(rel)))
            }).collect();
            if perdidas.is_empty() { return Ok(fs::remove_dir_all(pasta)?) }
            tratadas.extend(self.guardar(pasta, &perdidas, quando, guardadas)?);
        }
        // Não para de mudar. A pasta inteira sai do caminho, sem ser apagada.
        let por_fora = self.raiz.join(POR_FORA);
        fs::create_dir_all(&por_fora)?;
        let mut destino = por_fora.join(format!("{quando} edição inteira"));
        for n in 2.. { if !destino.exists() { break } destino = por_fora.join(format!("{quando} edição inteira {n}")) }
        fs::rename(pasta, &destino)?;
        guardadas.push(chave(destino.strip_prefix(&self.raiz)?));
        Ok(())
    }
    fn guardar(&self, pasta: &Path, quais: &[PathBuf], quando: &str, guardadas: &mut Vec<String>) -> R<Tratadas> {
        let mut tratadas = Tratadas::new();
        if quais.is_empty() { return Ok(tratadas) }
        let mut destino = self.raiz.join(POR_FORA).join(quando);
        for n in 2.. { if !quais.iter().any(|q| fs::symlink_metadata(destino.join(q)).is_ok()) { break } destino = self.raiz.join(POR_FORA).join(format!("{quando} {n}")) }
        for rel in quais { levar_anotando(pasta, &destino, rel, &mut tratadas)?; guardadas.push(destino.join(rel).strip_prefix(&self.raiz)?.to_string_lossy().into_owned()) }
        syncfs(fs::File::open(&self.raiz)?)?;
        Ok(tratadas)
    }
    pub fn publicar(&self, b: &Banco, paginas: Vec<Pagina>) -> R<Publicada> {
        let _vez = self.vez.lock().unwrap_or_else(|e| e.into_inner());
        let recuperadas = recuperar_midias(b)?;
        let c = b.leitura()?;
        // Uma transação de leitura: tudo o que segue vê o acervo do mesmo instante, mesmo que uma nota seja salva agora.
        let t = c.unchecked_transaction()?;
        let agora = instante(&t, &self.aparencia)?;
        let (quando, legivel): (String, String) = t.query_row("SELECT strftime('%Y-%m-%d %Hh%Mm%S', 'now', 'localtime'), strftime('%d/%m/%Y às %Hh%M', 'now', 'localtime')", [], |r| Ok((r.get(0)?, r.get(1)?)))?;
        let (atual, anterior, nova) = (self.raiz.join(PASTA), self.raiz.join(ANTERIOR), self.raiz.join(NOVA));
        let (r, novas) = (registro_de(&atual).unwrap_or_default(), paginas.iter().map(|p| (p.id.as_str(), p)).collect::<HashMap<_, _>>());
        let conferida = conferir(&atual, &r)?;
        let faltam = self.o_que_falta(&agora, &r, &conferida, &novas);
        if !faltam.is_empty() { return Ok(Publicada::Faltam(faltam)) }

        let (mut guardadas, mut levadas, mut ausentes, mut reaproveitadas) = (vec![], vec![], vec![], 0);
        for velha in [&nova, &anterior] { self.aposentar(velha, &quando, &mut guardadas)? }
        for sub in ["aparencia", "audio", "imagens", "pdfs"] { fs::create_dir_all(nova.join(sub))? }
        let mut arquivos: BTreeMap<String, Marca> = BTreeMap::new();
        let mut por = |nome: &str, id: Option<&str>, de: Option<&str>, sha256: String, original: Option<(u64, i64)>| { arquivos.insert(nome.into(), Marca { id: id.map(Into::into), de: de.map(Into::into), tamanho: 0, mexido: 0, sha256, original }); };
        for f in agora.fichas.iter() {
            let Some(nome) = agora.nomes.get(&f.id) else { continue };
            let destino = nova.join(nome);
            if f.tipo != "nota" {
                let original = f.arquivo.as_ref().map(|a| self.raiz.join("midia").join(a)).filter(|a| a.exists());
                let Some(original) = original else { ausentes.push(f.id.clone()); continue };
                let antes = mexido(&original)?;
                fs::copy(&original, &destino)?;
                let parado = (mexido(&original)? == antes).then_some(antes);
                // O resumo da edição anterior só vale se o arquivo do acervo é o mesmo de quando ela foi feita.
                let resumo = match r.arquivos.get(nome) { Some(m) if parado.is_some() && m.original == parado => m.sha256.clone(), _ => resumo_do_arquivo(&destino)? };
                por(nome, Some(&f.id), None, resumo, parado);
                continue;
            }
            let de = &agora.feitas_de[&f.id];
            if let Some(p) = novas.get(f.id.as_str()).filter(|p| p.de == *de) {
                let pagina = pagina(&t, f, &ligar(&p.html, &agora.nomes))?;
                fs::write(&destino, &pagina)?;
                por(nome, Some(&f.id), Some(de), resumo(pagina.as_bytes()), None);
            } else {
                fs::copy(atual.join(nome), &destino)?;
                let m = &r.arquivos[nome];
                // Alguém pode ter mexido entre a conferência e a cópia.
                if mexido(&atual.join(nome))? != (m.tamanho, m.mexido) && resumo_do_arquivo(&destino)? != m.sha256 { return Ok(Publicada::Faltam(vec![Falta { id: f.id.clone(), de: de.clone() }])) }
                por(nome, Some(&f.id), Some(de), m.sha256.clone(), None);
                reaproveitadas += 1;
            }
        }
        let indice = indice(&t, &agora, &legivel)?;
        for (nome, dados) in [("aparencia/notas.css", self.css.as_slice()), (INDICE, indice.as_bytes())] { fs::write(nova.join(nome), dados)?; por(nome, None, None, resumo(dados), None) }
        let mut tratadas = Tratadas::new();
        for rel in &conferida.alheias { if !nova.join(rel).exists() { levar_anotando(&atual, &nova, rel, &mut tratadas)?; levadas.push(rel.to_string_lossy().into_owned()) } }
        for (nome, m) in arquivos.iter_mut() { (m.tamanho, m.mexido) = mexido(&nova.join(nome))? }
        fs::write(nova.join(REGISTRO), serde_json::to_vec(&Registro { formato: 1, quando: quando.clone(), arquivos })?)?;

        let sem_registro = atual.exists() && registro_de(&atual).is_none();
        tratadas.extend(self.guardar(&atual, &if sem_registro { dentro(&atual)? } else { conferida.alteradas }, &quando, &mut guardadas)?);
        // Tudo no disco antes da troca. Depois de uma queda de energia, vale a edição antiga ou a nova, sempre inteira.
        syncfs(fs::File::open(&self.raiz)?)?;
        if atual.exists() {
            renameat_with(CWD, &nova, CWD, &atual, RenameFlags::EXCHANGE)?;
            fs::rename(&nova, &anterior)?;
            // A troca fica firme antes da anotação. Se a anotação faltar, a próxima publicação só guarda uma cópia a mais.
            fs::File::open(&self.raiz)?.sync_all()?;
            if anterior.join("aparencia").is_dir() { fs::write(anterior.join(TRATADAS), serde_json::to_vec(&tratadas)?)? }
        } else {
            fs::rename(&nova, &atual)?;
            fs::File::open(&self.raiz)?.sync_all()?;
        }
        Ok(Publicada::Sim(json!({ "quando": quando, "refeitas": agora.feitas_de.len() - reaproveitadas, "reaproveitadas": reaproveitadas, "guardadas": guardadas, "levadas": levadas, "ausentes": ausentes, "recuperadas": recuperadas })))
    }
}
fn igual(a: &Path, b: &Path) -> bool {
    match (fs::symlink_metadata(a), fs::symlink_metadata(b)) {
        (Ok(x), Ok(y)) if x.is_dir() && y.is_dir() => true,
        (Ok(x), Ok(y)) if x.is_symlink() && y.is_symlink() => fs::read_link(a).ok() == fs::read_link(b).ok(),
        (Ok(x), Ok(y)) => x.is_file() && y.is_file() && x.len() == y.len() && resumo_do_arquivo(a).ok() == resumo_do_arquivo(b).ok(),
        _ => false,
    }
}

/// A tela marca cada ligação com um sinal que ninguém digita, seguido do código. Aqui o código vira o nome do arquivo.
fn ligar(html: &str, nomes: &HashMap<String, String>) -> String {
    let mut partes = html.split('\u{E000}');
    let mut s = String::from(partes.next().unwrap_or(""));
    for p in partes {
        let fim = p.find(['"', '#']).unwrap_or(p.len());
        match nomes.get(&p[..fim]) { Some(nome) => s.push_str(&endereco(nome)), None => s.push_str("#apagada") }
        s.push_str(&p[fim..]);
    }
    s
}
fn em_script(id: &str, json: &str) -> String { format!("<script type=\"application/json\" id=\"{id}\">{}</script>", json.replace('<', "\\u003c")) }
fn folha(titulo: &str, corpo: &str, dados: &str) -> String {
    format!("<!doctype html>\n<html lang=\"pt-BR\" data-tema=\"claro\">\n<head><meta charset=\"utf-8\"><title>{}</title><link rel=\"stylesheet\" href=\"aparencia/notas.css\"></head>\n<body>\n<div class=\"folha\">{corpo}</div>\n{dados}\n</body>\n</html>\n", texto(titulo))
}
fn item(c: &Connection, n: i64) -> R<String> {
    Ok(c.prepare_cached("SELECT id, tipo, titulo, criado, alterado, conteudo, resto FROM itens WHERE n = ?1")?.query_row([n], |r| {
        let mut s = String::new();
        linha_em_json(&mut s, r)?;
        Ok(s)
    })?)
}
/// Os dados completos vão junto. Assim a página serve para ler e também para refazer a nota.
fn pagina(c: &Connection, f: &Ficha, html: &str) -> R<String> { Ok(folha(&f.titulo, html, &em_script("nota", &item(c, f.n)?))) }
/// Por onde começar a ler: os estudos, com o ponto em que cada um parou, e tudo o que há na pasta.
fn indice(c: &Connection, agora: &Instante, legivel: &str) -> R<String> {
    let estudos: Vec<String> = c.prepare("SELECT dados FROM estudos WHERE apagado IS NULL ORDER BY ordem")?.query_map([], |r| r.get(0))?.collect::<Result<_, _>>()?;
    let titulos: HashMap<&str, &str> = agora.fichas.iter().map(|f| (f.id.as_str(), f.titulo.as_str())).collect();
    let liga = |id: &str| {
        let Some(titulo) = titulos.get(id) else { return "nota apagada".into() };
        let titulo = texto(if titulo.is_empty() { "Sem título" } else { titulo });
        agora.nomes.get(id).map_or(titulo.clone(), |n| format!("<a href=\"{}\">{titulo}</a>", endereco(n)))
    };
    let mut s = format!("<h1>Notas</h1><p>Esta pasta mostra o acervo como ele estava em {legivel}.</p>");
    for e in &estudos {
        let e: Value = serde_json::from_str(e)?;
        let campo = |v: &Value| texto(v.as_str().unwrap_or(""));
        write!(s, "<h2>{}</h2>", campo(&e["nome"]))?;
        if e["proximo"].as_str().is_some_and(|p| !p.is_empty()) { write!(s, "<p>Próximo passo: {}</p>", campo(&e["proximo"]))? }
        if let Some(id) = e["parada"]["item"].as_str() { write!(s, "<p>Parou em {}, no trecho “{}”.</p>", liga(id), campo(&e["parada"]["trecho"]))? }
        let abertas: Vec<String> = e["abertas"].as_array().into_iter().flatten().filter_map(Value::as_str).map(liga).collect();
        if !abertas.is_empty() { write!(s, "<p>Notas abertas: {}</p>", abertas.join(", "))? }
    }
    for (titulo, notas) in [("Todas as notas", true), ("Áudios, imagens, vídeos e quadros", false)] {
        let mut linhas: Vec<&Ficha> = agora.fichas.iter().filter(|f| (f.tipo == "nota") == notas).collect();
        linhas.sort_by_key(|f| (f.titulo.to_lowercase(), &f.id));
        write!(s, "<h2>{titulo}</h2><ul>{}</ul>", linhas.iter().map(|f| format!("<li>{}</li>", liga(&f.id))).collect::<String>())?;
    }
    let materiais: Vec<String> = agora.fichas.iter().filter(|f| f.tipo != "nota").map(|f| item(c, f.n)).collect::<R<_>>()?;
    Ok(folha("Notas", &s, &em_script("acervo", &format!("{{\"estudos\":[{}],\"materiais\":[{}]}}", estudos.join(","), materiais.join(",")))))
}

#[cfg(test)]
mod testes {
    use super::*;
    #[test]
    fn nomes_nunca_se_repetem() {
        let titulos = ["Ataque/decay", "Ataque:decay", "Ataque-decay", "Ataque-decay", "ATAQUE-DECAY", "", "", "Sem título", "á", "a\u{301}", "CON", ".oculto", "~$x", "fim. ", "../../fora", &"é".repeat(400), "linha\nnova\t", "100% #1 <b>?</b>"];
        let nomes: Vec<String> = titulos.iter().enumerate().map(|(i, t)| nome_de(t, &format!("k{i}"), "html")).collect();
        assert_eq!(nomes.iter().map(|n| n.to_lowercase()).collect::<HashSet<_>>().len(), titulos.len());
        for n in &nomes { assert!(n.len() <= 255 - 64 && !n.starts_with(['.', '~', ' ']) && !n.contains(['/', '\\', ':', '%', '#', '\n']), "{n}") }
        assert_eq!(nome_de("Ataque da nota", "ataque", "html"), "Ataque da nota (ataque).html");
    }
}
