use crate::{Motor, corpus};
use std::path::{Path, PathBuf};
use std::time::Instant;

fn ms(t: Instant) -> f64 { t.elapsed().as_secs_f64() * 1000.0 }
fn resumo(mut xs: Vec<f64>) -> String {
    xs.sort_by(f64::total_cmp);
    let q = |p: f64| xs[((xs.len() as f64 * p) as usize).min(xs.len() - 1)];
    format!("mediana {:.2} · p95 {:.2} · pior {:.2} ms", q(0.5), q(0.95), q(1.0))
}
fn memoria(campo: &str) -> u64 {
    std::fs::read_to_string("/proc/self/status").unwrap_or_default().lines().find_map(|l| l.strip_prefix(campo)).and_then(|l| l.split_whitespace().next()?.parse::<u64>().ok()).unwrap_or(0) / 1024
}
fn tamanho(p: &Path) -> u64 {
    std::fs::read_dir(p).into_iter().flatten().flatten().map(|e| e.metadata().map_or(0, |m| if m.is_dir() { tamanho(&e.path()) } else { m.len() })).sum()
}
/// `preparar corpus.txt N pasta` · `criar` · `usar`
pub fn principal<M: Motor>() {
    let a: Vec<String> = std::env::args().collect();
    let (acao, arquivo, n, base) = (a[1].as_str(), &a[2], a[3].parse::<usize>().unwrap(), PathBuf::from(&a[4]));
    let (pasta, prova) = (base.join(M::NOME), base.join("prova.json"));
    match acao {
        "preparar" => {
            let notas = corpus::notas(arquivo, n);
            let p = corpus::prova(&notas);
            println!("{} notas, {:.1} milhões de palavras, {:.0} MB de texto", n, p.palavras as f64 / 1e6, notas.iter().map(|n| n.texto.len()).sum::<usize>() as f64 / 1e6);
            std::fs::create_dir_all(&base).unwrap();
            std::fs::write(prova, serde_json::to_vec(&p).unwrap()).unwrap();
        }
        "criar" => {
            let notas = corpus::notas(arquivo, n);
            let _ = std::fs::remove_dir_all(&pasta);
            std::fs::create_dir_all(&pasta).unwrap();
            let t = Instant::now();
            M::criar(&pasta, &notas);
            println!("{:<8} criar: {:.1} s · {:.0} MB em disco", M::NOME, ms(t) / 1000.0, tamanho(&pasta) as f64 / 1e6);
        }
        "usar" => {
            let p: corpus::Prova = serde_json::from_slice(&std::fs::read(prova).unwrap()).unwrap();
            let antes = memoria("VmRSS:");
            let t = Instant::now();
            let mut m = M::abrir(&pasta);
            let abrir = ms(t);
            let t = Instant::now();
            let primeira = m.buscar("arquivo", 20).len();
            println!("{:<8} abrir: {abrir:.1} ms · primeira busca: {:.1} ms ({primeira} achados)", M::NOME, ms(t));
            for (nome, consultas) in &p.consultas {
                let (mut tempos, mut acertos, mut com_gabarito, mut vazias) = (vec![], 0, 0, 0);
                for c in consultas {
                    let t = Instant::now();
                    let r = m.buscar(&c.texto, 10);
                    tempos.push(ms(t));
                    vazias += usize::from(r.is_empty());
                    if !c.certas.is_empty() { com_gabarito += 1; acertos += usize::from(r.iter().any(|x| c.certas.binary_search(&x.id).is_ok())) }
                }
                let certo = if com_gabarito > 0 { format!(" · acertou {acertos}/{com_gabarito}") } else { String::new() };
                println!("{:<8} {nome:<22} {}{certo}{}", M::NOME, resumo(tempos), if vazias > 0 { format!(" · {vazias} sem resultado") } else { String::new() });
            }
            let (mut tempos, mut vistas) = (vec![], 0);
            for (i, n) in p.mudancas.iter().enumerate() {
                let t = Instant::now();
                m.atualizar(n);
                tempos.push(ms(t));
                vistas += usize::from(m.buscar(&format!("marcador{i}xyz"), 5).first().is_some_and(|a| a.id == n.id));
            }
            println!("{:<8} {:<22} {} · {vistas}/{} encontradas em seguida", M::NOME, "salvar uma nota", resumo(tempos), p.mudancas.len());
            println!("{:<8} memória: {} MB além da base · pico {} MB", M::NOME, memoria("VmRSS:").saturating_sub(antes), memoria("VmHWM:"));
            m.terminar();
        }
        // salva sem parar e avisa cada nota confirmada, até alguém matar o processo
        "bater" => {
            let p: corpus::Prova = serde_json::from_slice(&std::fs::read(prova).unwrap()).unwrap();
            let mut m = M::abrir(&pasta);
            for i in 0.. {
                let mut n = p.mudancas[i % p.mudancas.len()].clone();
                n.texto = format!("{} batida{i}{}", n.texto, a[5]);
                m.atualizar(&n);
                println!("{i} {}", n.id);
            }
        }
        // depois da queda: abre, confere e procura a última nota confirmada
        "conferir" => {
            let m = M::abrir(&pasta);
            let r = m.buscar(&a[5], 5);
            println!("{} · {}", m.conferir().map_or_else(|e| format!("QUEBRADO {e}"), |()| "inteiro".into()), if r.first().is_some_and(|x| x.id.to_string() == a[6]) { "última nota encontrada" } else { "ÚLTIMA NOTA PERDIDA" });
        }
        _ => panic!("preparar, criar ou usar"),
    }
}
