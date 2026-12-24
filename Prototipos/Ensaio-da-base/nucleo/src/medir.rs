//! Só para medir: põe o roteiro na página, guarda os números e faz gestos de teclado e mouse numa tela de teste.
use crate::acervo::{Pedido, Resposta};
use serde_json::json;
use std::io::Write;
use std::path::PathBuf;
use std::process::Command;

pub struct Medicao {
    roteiro: Option<PathBuf>,
    relato: Option<PathBuf>,
    plano: String,
    /// A tela onde os gestos podem acontecer. Nunca a de quem usa o computador.
    tela: Option<String>,
}
impl Medicao {
    pub fn do_ambiente() -> Self {
        let v = |n: &str| std::env::var(n).ok().filter(|v| !v.is_empty());
        let tela = v("NOTAS_TELA_DE_TESTE").filter(|t| Some(t.clone()) == v("DISPLAY") && t != ":0");
        Self { roteiro: v("NOTAS_ROTEIRO").map(Into::into), relato: v("NOTAS_RELATO").map(Into::into), plano: v("NOTAS_PLANO").unwrap_or_else(|| "{}".into()), tela }
    }
    pub fn atender(&self, p: &Pedido) -> Option<Resposta> {
        let roteiro = self.roteiro.as_ref()?;
        let resposta = match p.caminho.as_str() {
            "/medir/roteiro.js" => Resposta::nova(200, "text/javascript; charset=utf-8", std::fs::read(roteiro).unwrap_or_default()),
            "/medir/plano" => Resposta::nova(200, "application/json", self.plano.clone().into_bytes()),
            "/medir/relato" => {
                if let Some(arquivo) = &self.relato {
                    let mut linha = p.corpo.clone();
                    linha.push(b'\n');
                    let _ = std::fs::OpenOptions::new().create(true).append(true).open(arquivo).and_then(|mut f| f.write_all(&linha));
                }
                Resposta::json(200, &json!({ "ok": true }))
            }
            "/medir/gesto" => {
                let argumentos: Vec<String> = serde_json::from_slice(&p.corpo).unwrap_or_default();
                let Some(tela) = &self.tela else { return Some(Resposta::json(403, &json!({ "erro": "sem tela de teste" }))) };
                let feito = Command::new("xdotool").args(argumentos).env("DISPLAY", tela).env_remove("WAYLAND_DISPLAY").output();
                Resposta::json(200, &json!({ "ok": feito.is_ok_and(|s| s.status.success()) }))
            }
            outro => {
                let nome = outro.strip_prefix("/medir/sons/").filter(|n| !n.contains('/'))?;
                Resposta::nova(200, "application/octet-stream", std::fs::read(roteiro.with_file_name("sons").join(nome)).unwrap_or_default())
            }
        };
        Some(resposta)
    }
    pub fn pagina(&self, mut r: Resposta, p: &Pedido) -> Resposta {
        if self.roteiro.is_some() && p.caminho == "/" {
            r.corpo.extend_from_slice(b"<script type=\"module\" src=\"/medir/roteiro.js\"></script>");
        }
        r
    }
}
