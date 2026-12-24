//! Palavras sem acento e correção de digitação.
use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};

/// Minúsculas e sem acento: "Áudio" vira "audio".
pub fn simples(texto: &str) -> String {
    if texto.is_ascii() { return texto.to_ascii_lowercase() }
    texto.nfd().filter(|c| !is_combining_mark(*c)).flat_map(char::to_lowercase).collect()
}
pub fn separar(texto: &str) -> impl Iterator<Item = &str> {
    texto.split(|c: char| !c.is_alphanumeric()).filter(|p| !p.is_empty())
}
/// Quantos erros aceitar numa palavra deste tamanho.
pub fn tolerancia(letras: usize) -> usize {
    match letras { 0..=3 => 0, 4..=7 => 1, _ => 2 }
}
/// Distância entre palavras, contando a troca de duas letras vizinhas como um erro só. Desiste ao passar de `limite`.
pub fn distancia(a: &[u8], b: &[u8], limite: usize) -> Option<usize> {
    if a.len().abs_diff(b.len()) > limite { return None }
    let (mut antes2, mut antes, mut atual) = ([0usize; 48], [0usize; 48], [0usize; 48]);
    if b.len() >= 47 { return None }
    for (j, v) in antes.iter_mut().enumerate().take(b.len() + 1) { *v = j }
    for i in 1..=a.len() {
        atual[0] = i;
        let mut menor = i;
        for j in 1..=b.len() {
            let mut v = (antes[j] + 1).min(atual[j - 1] + 1).min(antes[j - 1] + usize::from(a[i - 1] != b[j - 1]));
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] { v = v.min(antes2[j - 2] + 1) }
            atual[j] = v;
            menor = menor.min(v);
        }
        if menor > limite { return None }
        (antes2, antes, atual) = (antes, atual, antes2);
    }
    (antes[b.len()] <= limite).then_some(antes[b.len()])
}
/// Todas as palavras do acervo, com em quantas notas cada uma aparece.
#[derive(Default)]
pub struct Vocabulario(pub Vec<(String, u32)>);
impl Vocabulario {
    /// As palavras mais parecidas: primeiro as de menor distância, depois as mais usadas.
    pub fn parecidas(&self, palavra: &str, quantas: usize) -> Vec<&str> {
        let limite = tolerancia(palavra.len());
        if limite == 0 { return vec![] }
        let mut r: Vec<(usize, u32, &str)> = self.0.iter().filter_map(|(p, n)| distancia(palavra.as_bytes(), p.as_bytes(), limite).filter(|d| *d > 0).map(|d| (d, *n, p.as_str()))).collect();
        r.sort_by(|a, b| a.0.cmp(&b.0).then(b.1.cmp(&a.1)));
        r.truncate(quantas);
        r.into_iter().map(|x| x.2).collect()
    }
}
#[cfg(test)]
mod testes {
    use super::*;
    #[test]
    fn acentos_e_erros() {
        assert_eq!(simples("Áudio, Ação e CORAÇÃO"), "audio, acao e coracao");
        assert_eq!(distancia(b"oscilador", b"oscilaodr", 2), Some(1));
        assert_eq!(distancia(b"filtro", b"filro", 1), Some(1));
        assert_eq!(distancia(b"filtro", b"canto", 2), None);
        assert_eq!(distancia(b"nota", b"nota", 1), Some(0));
    }
}
