//! Servidor local. Serve para abrir a mesma página em outros navegadores e comparar.
use crate::acervo::{Acervo, Pedido};
use crate::medir::Medicao;
use std::sync::Arc;
use tiny_http::{Header, Response, Server};

pub fn servir(porta: u16, acervo: Arc<Acervo>, medicao: Arc<Medicao>) -> u16 {
    // Ao fechar e abrir em seguida, o processo anterior ainda segura a porta por um instante.
    let mut tentativas = 0;
    let servidor = Arc::new(loop {
        match Server::http(("127.0.0.1", porta)) {
            Ok(s) => break s,
            Err(_) if tentativas < 60 => { tentativas += 1; std::thread::sleep(std::time::Duration::from_millis(50)) }
            Err(e) => panic!("porta ocupada: {e}"),
        }
    });
    let porta = servidor.server_addr().to_ip().map_or(porta, |e| e.port());
    for _ in 0..8 {
        let (servidor, acervo, medicao) = (servidor.clone(), acervo.clone(), medicao.clone());
        std::thread::spawn(move || {
            while let Ok(mut req) = servidor.recv() {
                let (caminho, consulta) = req.url().split_once('?').map_or((req.url().to_string(), String::new()), |(a, b)| (a.into(), b.into()));
                let cabecalho = |nome: &'static str| req.headers().iter().find(|h| h.field.equiv(nome)).map(|h| h.value.to_string());
                // Outra página aberta no navegador diz de onde veio, mesmo quando é deste computador.
                let de_fora = cabecalho("origin").is_some_and(|o| o.split_once("://").map(|(_, h)| h.to_string()) != cabecalho("host"))
                    || cabecalho("sec-fetch-site").is_some_and(|s| s == "cross-site" || s == "same-site");
                let mut p = Pedido { de_fora, metodo: req.method().to_string(), caminho, consulta, x_notas: cabecalho("x-notas"), faixa: cabecalho("range"), corpo: vec![] };
                if req.as_reader().read_to_end(&mut p.corpo).is_err() { continue }
                let r = medicao.atender(&p).unwrap_or_else(|| medicao.pagina(acervo.atender(&p), &p));
                let mut resposta = Response::from_data(r.corpo).with_status_code(r.codigo)
                    // Em pedaços, a resposta não diria o tamanho, e a tela precisa dele para desenhar a onda de um áudio.
                    .with_chunked_threshold(usize::MAX);
                for (nome, valor) in std::iter::once(("content-type", r.tipo.to_string())).chain(r.extras) {
                    if let Ok(h) = Header::from_bytes(nome, valor) { resposta.add_header(h) }
                }
                let _ = req.respond(resposta);
            }
        });
    }
    porta
}
