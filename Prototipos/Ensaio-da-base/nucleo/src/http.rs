//! Servidor local. Serve para abrir a mesma página em outros navegadores e comparar.
use crate::acervo::{Acervo, Pedido};
use crate::medir::Medicao;
use std::sync::Arc;
use tiny_http::{Header, Response, Server};

pub fn servir(porta: u16, acervo: Arc<Acervo>, medicao: Arc<Medicao>) -> u16 {
    let servidor = Arc::new(Server::http(("127.0.0.1", porta)).expect("porta ocupada"));
    let porta = servidor.server_addr().to_ip().map_or(porta, |e| e.port());
    for _ in 0..8 {
        let (servidor, acervo, medicao) = (servidor.clone(), acervo.clone(), medicao.clone());
        std::thread::spawn(move || {
            while let Ok(mut req) = servidor.recv() {
                let (caminho, consulta) = req.url().split_once('?').map_or((req.url().to_string(), String::new()), |(a, b)| (a.into(), b.into()));
                let cabecalho = |nome: &'static str| req.headers().iter().find(|h| h.field.equiv(nome)).map(|h| h.value.to_string());
                let mut p = Pedido { metodo: req.method().to_string(), caminho, consulta, x_notas: cabecalho("x-notas"), faixa: cabecalho("range"), corpo: vec![] };
                if req.as_reader().read_to_end(&mut p.corpo).is_err() { continue }
                let r = medicao.atender(&p).unwrap_or_else(|| medicao.pagina(acervo.atender(&p), &p));
                let mut resposta = Response::from_data(r.corpo).with_status_code(r.codigo);
                for (nome, valor) in std::iter::once(("content-type", r.tipo.to_string())).chain(r.extras) {
                    if let Ok(h) = Header::from_bytes(nome, valor) { resposta.add_header(h) }
                }
                let _ = req.respond(resposta);
            }
        });
    }
    porta
}
