//! Um acervo inventado com frases reais em português, e as consultas para ele.
use crate::palavras::{separar, simples};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};

#[derive(Clone, Serialize, Deserialize)]
pub struct Nota { pub id: u32, pub titulo: String, pub texto: String }
#[derive(Serialize, Deserialize)]
pub struct Consulta { pub texto: String, /// notas que têm a palavra certa, para saber se a busca acertou
    pub certas: Vec<u32> }
#[derive(Serialize, Deserialize)]
pub struct Prova { pub consultas: BTreeMap<String, Vec<Consulta>>, pub mudancas: Vec<Nota>, pub palavras: usize }

pub struct Sorte(pub u64);
impl Sorte {
    pub fn proximo(&mut self) -> u64 { self.0 ^= self.0 << 13; self.0 ^= self.0 >> 7; self.0 ^= self.0 << 17; self.0 }
    pub fn ate(&mut self, n: usize) -> usize { (self.proximo() % n.max(1) as u64) as usize }
    pub fn fracao(&mut self) -> f64 { (self.proximo() >> 11) as f64 / (1u64 << 53) as f64 }
}
/// Palavra inventada, pronunciável. Faz o papel de nomes próprios e termos raros.
fn inventada(s: &mut Sorte) -> String {
    let (c, v) = (["b", "c", "d", "f", "g", "l", "m", "n", "p", "r", "s", "t", "v", "br", "cr", "tr", "pl", "lh", "nh"], ["a", "e", "i", "o", "u", "ão", "é", "á"]);
    (0..3 + s.ate(3)).map(|_| format!("{}{}", c[s.ate(c.len())], v[s.ate(v.len())])).collect()
}
pub fn notas(arquivo: &str, quantas: usize) -> Vec<Nota> {
    let texto = std::fs::read_to_string(arquivo).expect("corpus");
    let mut origens: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
    for l in texto.lines() { if let Some((o, f)) = l.split_once('\t') { origens.entry(o).or_default().push(f) } }
    let origens: Vec<Vec<&str>> = origens.into_values().filter(|v| v.len() >= 8).collect();
    let peso: Vec<usize> = origens.iter().scan(0, |t, v| { *t += v.len(); Some(*t) }).collect();
    let mut s = Sorte(20261223);
    let nomes: Vec<String> = (0..40_000).map(|_| inventada(&mut s)).collect();
    (0..quantas as u32).map(|id| {
        let alvo = s.ate(*peso.last().unwrap());
        let frases = &origens[peso.partition_point(|p| *p <= alvo)];
        // a maioria das notas é curta, algumas são longas e uma em duzentas é enorme
        let tamanho = if id % 200 == 199 { 12_000 } else { (150.0 * (-2.0 * (1.0 - s.fracao()).ln()).sqrt().powf(2.2)) as usize + 20 };
        let (mut corpo, mut n, mut i) = (String::new(), 0, s.ate(frases.len()));
        while n < tamanho {
            let f = frases[i % frases.len()];
            corpo.push_str(f);
            n += f.split(' ').count();
            if s.ate(4) == 0 { corpo.push(' '); let k = (s.fracao().powi(3) * nomes.len() as f64) as usize; corpo.push_str(&nomes[k]); n += 1 }
            corpo.push(if s.ate(4) == 0 { '\n' } else { ' ' });
            i += if s.ate(12) == 0 { s.ate(frases.len()) } else { 1 };
        }
        let titulo = frases[(i * 7) % frases.len()].split(' ').take(5).collect::<Vec<_>>().join(" ");
        Nota { id, titulo, texto: corpo }
    }).collect()
}
fn com_erro(p: &str, s: &mut Sorte) -> String {
    let mut l: Vec<char> = p.chars().collect();
    let i = 1 + s.ate(l.len() - 2);
    match s.ate(4) {
        0 => { l.remove(i); }
        1 => l.swap(i, i + 1),
        2 => l.insert(i, l[i]),
        _ => l[i] = ['a', 'e', 'i', 'o', 's', 'r', 'n'][s.ate(7)],
    }
    l.into_iter().collect()
}
pub fn prova(notas: &[Nota]) -> Prova {
    let mut onde: HashMap<String, Vec<u32>> = HashMap::new();
    let mut acentuadas: HashMap<String, String> = HashMap::new();
    let mut palavras = 0;
    for n in notas {
        for p in separar(&n.texto).chain(separar(&n.titulo)) {
            palavras += 1;
            let q = simples(p);
            let v = onde.entry(q.clone()).or_default();
            if v.last() != Some(&n.id) { v.push(n.id) }
            if !p.is_ascii() { acentuadas.entry(q).or_insert_with(|| p.to_lowercase()); }
        }
    }
    let mut s = Sorte(77);
    let mut lista: Vec<(&String, &Vec<u32>)> = onde.iter().filter(|(p, _)| p.len() >= 4 && p.bytes().all(|b| b.is_ascii_lowercase())).collect();
    lista.sort();
    let sortear = |s: &mut Sorte, min: usize, max: usize, letras: usize| loop { let (p, v) = lista[s.ate(lista.len())]; if (min..=max).contains(&v.len()) && p.len() >= letras { break (p.clone(), v.clone()) } };
    let total = notas.len();
    let mut c: BTreeMap<String, Vec<Consulta>> = BTreeMap::new();
    let mut por = |nome: &str, texto: String, certas: Vec<u32>| c.entry(nome.into()).or_default().push(Consulta { texto, certas });
    for _ in 0..200 {
        let (p, v) = sortear(&mut s, total / 20, total, 4); por("palavra comum", p, v);
        let (p, v) = sortear(&mut s, 1, 5, 5); por("palavra rara", p, v);
        let n = &notas[s.ate(total)]; let ps: Vec<&str> = separar(&n.texto).filter(|p| p.len() >= 5).collect();
        por("duas palavras", format!("{} {}", ps[s.ate(ps.len())], ps[s.ate(ps.len())]), vec![n.id]);
        let (p, _) = sortear(&mut s, 3, total / 10, 7); por("começo da palavra", p[..3 + s.ate(2)].into(), vec![]);
        let (p, v) = loop { let (p, v) = sortear(&mut s, 1, total, 5); if acentuadas.contains_key(&p) { break (p, v) } }; por("sem acento", p, v);
        let (e, v) = loop { let (p, v) = sortear(&mut s, 1, 200, 6); let e = com_erro(&p, &mut s); if e != p && !onde.contains_key(&e) && !lista[lista.partition_point(|x| *x.0 < e)..].first().is_some_and(|x| x.0.starts_with(&e)) { break (e, v) } }; por("com erro de digitação", e, v);
    }
    let mudancas = (0..150).map(|i| { let mut n = notas[s.ate(total)].clone(); n.texto.push_str(&format!(" marcador{i}xyz")); n }).collect();
    Prova { consultas: c, mudancas, palavras }
}
