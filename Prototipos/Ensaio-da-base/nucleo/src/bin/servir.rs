//! O núcleo sozinho, atendendo por HTTP em 127.0.0.1.
use std::sync::Arc;
fn main() {
    let caminho = |n: &str, padrao: &str| std::path::PathBuf::from(std::env::var(n).unwrap_or_else(|_| padrao.into()));
    let acervo = nucleo::acervo::Acervo::abrir(caminho("NOTAS_DADOS", "dados"), caminho("NOTAS_PAGINA", "pagina"), caminho("NOTAS_FONTES", "pagina/fonts"), Some(&caminho("NOTAS_EXEMPLO", "exemplo"))).expect("acervo");
    // NOTAS_GUARDAR=sqlite troca os arquivos pelo banco
    let acervo = if std::env::var("NOTAS_GUARDAR").is_ok_and(|v| v == "sqlite") { acervo.com_banco().unwrap_or_else(|e| { eprintln!("{e}"); std::process::exit(1) }) } else { acervo };
    let porta = nucleo::http::servir(std::env::var("NOTAS_PORTA").ok().and_then(|p| p.parse().ok()).unwrap_or(0), Arc::new(acervo), Arc::new(nucleo::medir::Medicao::do_ambiente()));
    println!("http://127.0.0.1:{porta}/");
    loop { std::thread::park() }
}
