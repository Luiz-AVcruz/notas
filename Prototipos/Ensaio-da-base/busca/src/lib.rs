//! Compara jeitos de procurar com o mesmo acervo, as mesmas consultas e as mesmas regras:
//! todas as palavras precisam aparecer, a última pode estar incompleta, acento não importa,
//! e um erro de digitação só entra em jogo quando quase nada foi encontrado.
pub mod corpus;
pub mod medir;
pub mod palavras;

pub struct Achado {
    pub id: u32,
    pub trecho: String,
}
pub trait Motor: Sized {
    const NOME: &'static str;
    fn criar(pasta: &std::path::Path, notas: &[corpus::Nota]);
    fn abrir(pasta: &std::path::Path) -> Self;
    fn buscar(&self, consulta: &str, limite: usize) -> Vec<Achado>;
    /// Grava a nota mudada e só volta quando uma busca nova já a enxerga.
    fn atualizar(&mut self, nota: &corpus::Nota);
    fn terminar(self) {}
    /// Verifica se o que está em disco continua inteiro. Devolve o que achou de errado.
    fn conferir(&self) -> Result<(), String> { Ok(()) }
}
