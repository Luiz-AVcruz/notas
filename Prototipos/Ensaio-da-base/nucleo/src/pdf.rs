//! As páginas de um PDF, desenhadas pelo poppler do sistema a cada pedido, como no `pdfs.ts` do protótipo.
use crate::acervo::Resposta;
use serde_json::{Value, json};
use std::path::Path;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::{Condvar, Mutex};

/// O que não deu certo, para a página dizer.
type R<T> = Result<T, &'static str>;
const DE_UMA_VEZ: usize = 3;
const LARGURA_MAXIMA: f64 = 4000.0;
static CORRENDO: Mutex<usize> = Mutex::new(0);
static VAGA: Condvar = Condvar::new();
/// Comprimir menos desenha em menos da metade do tempo, mas o poppler 26.01 ainda não tem a opção.
static SEM_COMPRESSAO: AtomicBool = AtomicBool::new(false);

/// Rolar depressa pede muitas páginas. Poucas são desenhadas por vez.
fn rodar(programa: &str, args: &[&str], caminho: &Path, fim: &[&str]) -> R<Vec<u8>> {
    {
        let mut n = VAGA.wait_while(CORRENDO.lock().unwrap_or_else(|e| e.into_inner()), |n| *n >= DE_UMA_VEZ).unwrap_or_else(|e| e.into_inner());
        *n += 1;
    }
    let saida = Command::new(programa).args(args).arg(caminho).args(fim).output();
    *CORRENDO.lock().unwrap_or_else(|e| e.into_inner()) -= 1;
    VAGA.notify_one();
    match saida {
        Ok(s) if s.status.success() => Ok(s.stdout),
        // O poppler não conhece uma das opções. Vem antes da senha, porque a ajuda que ele imprime também fala em "password".
        Ok(s) if s.status.code() == Some(99) => Err("opcao"),
        Ok(s) if String::from_utf8_lossy(&s.stderr).to_lowercase().contains("password") => Err("senha"),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Err("sem-poppler"),
        _ => Err("ilegivel"),
    }
}

/// Largura, altura e giro de cada página, em pontos e já giradas.
fn medir(caminho: &Path, de: usize, ate: usize) -> R<Vec<(f64, f64, i64)>> {
    let saida = rodar("pdfinfo", &["-f", &de.to_string(), "-l", &ate.to_string()], caminho, &[])?;
    let mut paginas: Vec<(f64, f64, i64)> = vec![];
    for linha in String::from_utf8_lossy(&saida).lines() {
        match linha.split_whitespace().collect::<Vec<_>>()[..] {
            ["Page", _, "size:", l, "x", a, ..] => paginas.push((l.parse().unwrap_or(1.0), a.parse().unwrap_or(1.0), 0)),
            // O giro vem na linha seguinte à do tamanho da mesma página.
            ["Page", _, "rot:", giro, ..] => if let Some(p) = paginas.last_mut() {
                p.2 = giro.parse::<i64>().unwrap_or(0) % 360;
                if p.2 % 180 != 0 { *p = (p.1, p.0, p.2) }
            },
            _ => {}
        }
    }
    if paginas.is_empty() { Err("ilegivel") } else { Ok(paginas) }
}
/// O texto inteiro, uma página em cada posição. "cru" deixa cada linha como está, sem juntar palavras partidas.
fn texto(caminho: &Path, cru: bool) -> R<Value> {
    let saida = rodar("pdftotext", if cru { &["-raw", "-cropbox", "-enc", "UTF-8"] } else { &["-cropbox", "-enc", "UTF-8"] }, caminho, &["-"])?;
    let tudo = String::from_utf8_lossy(&saida).into_owned();
    let mut paginas: Vec<&str> = tudo.split('\u{c}').collect();
    paginas.pop();
    Ok(json!(paginas))
}

fn caixa(s: &str) -> [f64; 4] {
    ["xMin", "yMin", "xMax", "yMax"].map(|nome| s.split_once(&format!("{nome}=\"")).and_then(|(_, r)| r.split('"').next()?.parse().ok()).unwrap_or(0.0))
}
/// O lado para o qual se lê a linha. A ordem das palavras diz. Com uma só, vale o giro da página.
fn giro_da_linha(c: [f64; 4], palavras: &[[f64; 4]], pagina: i64) -> i64 {
    let (Some(a), Some(b)) = (palavras.first(), palavras.last()) else { return 0 };
    if c[3] - c[1] > (c[2] - c[0]) * 1.2 {
        let andou = if a[1] != b[1] { b[1] - a[1] } else if pagina == 270 { -1.0 } else { 1.0 };
        return if andou > 0.0 { 90 } else { 270 };
    }
    if pagina == 180 && b[0] <= a[0] { 180 } else { 0 }
}
fn linha(xml: &str, giro: i64) -> Value {
    let c = caixa(xml.split('>').next().unwrap_or(""));
    let palavras: Vec<([f64; 4], &str)> = xml.split("<word ").skip(1).filter_map(|p| { let (antes, resto) = p.split_once('>')?; Some((caixa(antes), resto.split_once("</word>")?.0)) }).collect();
    let escrito = palavras.iter().map(|p| p.1).collect::<Vec<_>>().join(" ").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace("&amp;", "&");
    let caixas: Vec<_> = palavras.iter().map(|p| p.0).collect();
    json!([c[0], c[1], c[2] - c[0], c[3] - c[1], escrito, giro_da_linha(c, &caixas, giro)])
}
/// Onde está cada linha da página, para escolher e copiar por cima do desenho.
fn linhas(caminho: &Path, pagina: usize) -> R<Value> {
    // O pdftotext dá as linhas já giradas, mas o tamanho da página sem girar.
    let (largura, altura, giro) = medir(caminho, pagina, pagina)?[0];
    let n = pagina.to_string();
    let saida = rodar("pdftotext", &["-f", &n, "-l", &n, "-cropbox", "-bbox-layout", "-enc", "UTF-8"], caminho, &["-"])?;
    let blocos: Vec<Vec<Value>> = String::from_utf8_lossy(&saida).split("<block ").skip(1).map(|b| b.split("<line ").skip(1).map(|l| linha(l, giro)).collect()).collect();
    Ok(json!({ "largura": largura, "altura": altura, "blocos": blocos }))
}

/// `parte` é vazia para os tamanhos das páginas, "texto", ou o número de uma página.
pub fn atender(caminho: &Path, metodo: &str, parte: &str, consulta: &str) -> Resposta {
    if !caminho.is_file() { return Resposta::erro(404, "ausente") }
    if metodo == "POST" && parte == "fora" {
        // Espera em outra linha, para o processo que terminou não ficar pendurado.
        if let Ok(mut p) = Command::new("xdg-open").arg(caminho).spawn() { std::thread::spawn(move || p.wait()); }
        return Resposta::ok();
    }
    if metodo != "GET" { return Resposta::erro(404, "não encontrado") }
    let pedido = |nome: &str| consulta.split('&').map(|c| c.split_once('=').unwrap_or((c, ""))).find(|(n, _)| *n == nome).map(|(_, v)| v);
    let pagina = parte.parse::<usize>().ok().filter(|n| *n > 0);
    let feito = match (parte, pagina) {
        ("", _) => medir(caminho, 1, 100_000).map(|p| Resposta::json(200, &json!(p.iter().map(|p| [p.0, p.1]).collect::<Vec<_>>()))),
        ("texto", _) => texto(caminho, pedido("cru").is_some()).map(|t| Resposta::json(200, &t)),
        (_, None) => return Resposta::erro(404, "não encontrado"),
        (_, Some(n)) if pedido("linhas").is_some() => linhas(caminho, n).map(|l| guardar(Resposta::json(200, &l))),
        (_, Some(n)) => {
            let largura = pedido("largura").and_then(|l| l.parse::<f64>().ok()).filter(|l| *l > 0.0).unwrap_or(1200.0).clamp(100.0, LARGURA_MAXIMA).round().to_string();
            let n = n.to_string();
            let desenhar = || {
                let mut args = vec!["-f", &n, "-l", &n, "-cropbox", "-scale-to-x", &largura, "-scale-to-y", "-1", "-png"];
                if !SEM_COMPRESSAO.load(Relaxed) { args.extend(["-pngcompression", "1"]) }
                rodar("pdftoppm", &args, caminho, &[])
            };
            let desenho = desenhar().or_else(|e| if e == "opcao" { SEM_COMPRESSAO.store(true, Relaxed); desenhar() } else { Err(e) });
            desenho.map(|d| guardar(Resposta::nova(200, "image/png", d)))
        }
    };
    feito.unwrap_or_else(|motivo| Resposta::erro(422, if motivo == "opcao" { "ilegivel" } else { motivo }))
}
/// O arquivo nunca muda depois de entrar no acervo.
fn guardar(mut r: Resposta) -> Resposta {
    r.extras.push(("cache-control", "private, max-age=31536000, immutable".into()));
    r
}

#[cfg(test)]
mod testes {
    use super::*;
    #[test]
    fn a_linha_sabe_para_que_lado_se_le() {
        let palavra = |x: f64, y: f64| [x, y, x + 10.0, y + 10.0];
        for (c, palavras, pagina, certo) in [
            ([0.0, 0.0, 100.0, 10.0], vec![palavra(0.0, 0.0), palavra(50.0, 0.0)], 0, 0),
            ([0.0, 0.0, 10.0, 100.0], vec![palavra(0.0, 0.0), palavra(0.0, 50.0)], 90, 90),
            ([0.0, 0.0, 10.0, 100.0], vec![palavra(0.0, 50.0), palavra(0.0, 0.0)], 270, 270),
            ([0.0, 0.0, 10.0, 100.0], vec![palavra(0.0, 0.0)], 270, 270),
            ([0.0, 0.0, 100.0, 10.0], vec![palavra(50.0, 0.0), palavra(0.0, 0.0)], 180, 180),
        ] { assert_eq!(giro_da_linha(c, &palavras, pagina), certo) }
        assert_eq!(linha(r#"xMin="1" yMin="2" xMax="31" yMax="12"><word xMin="1" yMin="2" xMax="31" yMax="12">a &amp;lt; b</word></line>"#, 0), json!([1.0, 2.0, 30.0, 10.0, "a &lt; b", 0]));
    }
}
