//! Sem índice: todas as notas ficam na memória, sem acento, e cada busca lê tudo.
use busca::palavras::{Vocabulario, separar, simples};
use busca::{Achado, Motor, corpus::Nota};
use memchr::memmem;
use rayon::prelude::*;
use std::collections::HashMap;
use std::io::Write;
use std::path::{Path, PathBuf};

struct Lida { id: u32, titulo: String, texto: String, original: String }
struct Direta { notas: Vec<Lida>, vocabulario: Vocabulario, pasta: PathBuf }
fn ler(n: Nota) -> Lida { Lida { id: n.id, titulo: simples(&n.titulo), texto: simples(&n.texto), original: n.texto } }
/// Quantas vezes o termo aparece no começo de uma palavra, até 8, e onde foi a primeira.
fn contar(f: &memmem::Finder, texto: &str, inteira: bool) -> (u32, usize) {
    let (b, mut n, mut primeira) = (texto.as_bytes(), 0, 0);
    for i in f.find_iter(b) {
        let fim = i + f.needle().len();
        if i > 0 && texto[..i].chars().next_back().is_some_and(char::is_alphanumeric) { continue }
        if inteira && texto[fim..].chars().next().is_some_and(char::is_alphanumeric) { continue }
        if n == 0 { primeira = i }
        n += 1;
        if n == 8 { break }
    }
    (n, primeira)
}
impl Direta {
    fn procurar(&self, grupos: &[Vec<String>], limite: usize) -> Vec<Achado> {
        let ultimo = grupos.len() - 1;
        let buscas: Vec<Vec<memmem::Finder>> = grupos.iter().map(|g| g.iter().map(|t| memmem::Finder::new(t.as_bytes())).collect()).collect();
        let mut r: Vec<(f32, u32, usize, usize)> = self.notas.par_iter().enumerate().filter_map(|(k, n)| {
            let (mut pontos, mut onde) = (0.0, usize::MAX);
            for (i, g) in buscas.iter().enumerate() {
                let (mut vezes, mut titulo) = (0, 0);
                for f in g {
                    let (v, p) = contar(f, &n.texto, i != ultimo);
                    if v > 0 { onde = onde.min(p) }
                    vezes += v;
                    titulo += contar(f, &n.titulo, i != ultimo).0;
                }
                if vezes + titulo == 0 { return None }
                pontos += vezes as f32 / (vezes as f32 + 1.0 + n.texto.len() as f32 / 4000.0) + 2.0 * titulo.min(1) as f32;
            }
            Some((pontos, n.id, k, if onde == usize::MAX { 0 } else { onde }))
        }).collect();
        r.sort_by(|a, b| b.0.total_cmp(&a.0));
        r.into_iter().take(limite).map(|(_, id, k, onde)| {
            let n = &self.notas[k];
            let letras = n.texto[..onde].chars().count();
            Achado { id, trecho: n.original.chars().skip(letras.saturating_sub(30)).take(110).collect() }
        }).collect()
    }
}
impl Motor for Direta {
    const NOME: &'static str = "direta";
    fn criar(pasta: &Path, notas: &[Nota]) {
        // no aplicativo seriam os próprios arquivos das notas; aqui, um arquivo só
        let mut f = std::io::BufWriter::new(std::fs::File::create(pasta.join("notas.jsonl")).unwrap());
        for n in notas { serde_json::to_writer(&mut f, n).unwrap(); f.write_all(b"\n").unwrap() }
    }
    fn abrir(pasta: &Path) -> Self {
        let dados = std::fs::read_to_string(pasta.join("notas.jsonl")).unwrap();
        let notas: Vec<Lida> = dados.par_lines().map(|l| ler(serde_json::from_str(l).unwrap())).collect();
        let contagem = notas.par_iter().fold(HashMap::<&str, (u32, u32)>::new, |mut m, n| {
            for p in separar(&n.texto) { let e = m.entry(p).or_insert((0, u32::MAX)); if e.1 != n.id { *e = (e.0 + 1, n.id) } }
            m
        }).reduce(HashMap::new, |mut a, b| { for (p, v) in b { a.entry(p).or_insert((0, 0)).0 += v.0 } a });
        let vocabulario = Vocabulario(contagem.into_iter().map(|(p, v)| (p.to_string(), v.0)).collect());
        Self { notas, vocabulario, pasta: pasta.into() }
    }
    fn buscar(&self, consulta: &str, limite: usize) -> Vec<Achado> {
        let q = simples(consulta);
        let termos: Vec<String> = separar(&q).map(String::from).collect();
        if termos.is_empty() { return vec![] }
        let r = self.procurar(&termos.iter().map(|t| vec![t.clone()]).collect::<Vec<_>>(), limite);
        if !r.is_empty() { return r }
        let grupos: Vec<Vec<String>> = termos.iter().map(|t| { let mut g = vec![t.clone()]; g.extend(self.vocabulario.parecidas(t, 6).into_iter().map(String::from)); g }).collect();
        if grupos.iter().all(|g| g.len() == 1) { r } else { self.procurar(&grupos, limite) }
    }
    fn atualizar(&mut self, nota: &Nota) {
        // grava a nota no arquivo dela e troca a cópia na memória
        let (destino, provisorio) = (self.pasta.join(format!("{}.json", nota.id)), self.pasta.join("provisorio"));
        std::fs::write(&provisorio, serde_json::to_vec(nota).unwrap()).unwrap();
        std::fs::rename(provisorio, destino).unwrap();
        let n = ler(nota.clone());
        if let Some(v) = self.notas.iter_mut().find(|v| v.id == n.id) { *v = n }
    }
}
fn main() { busca::medir::principal::<Direta>() }
