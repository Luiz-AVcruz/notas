//! Tantivy: um índice de busca em Rust, numa pasta à parte das notas.
use busca::palavras::{separar, simples, tolerancia};
use busca::{Achado, Motor, corpus::Nota};
use std::path::Path;
use tantivy::collector::TopDocs;
use tantivy::query::{BooleanQuery, BoostQuery, FuzzyTermQuery, Occur, Query, TermQuery};
use tantivy::schema::{FAST, Field, INDEXED, IndexRecordOption, STORED, Schema, TextFieldIndexing, TextOptions, Value};
use tantivy::snippet::SnippetGenerator;
use tantivy::tokenizer::{AsciiFoldingFilter, LowerCaser, RemoveLongFilter, SimpleTokenizer, TextAnalyzer};
use tantivy::{Index, IndexReader, IndexWriter, ReloadPolicy, TantivyDocument, Term, doc};

struct Tantivy { leitor: IndexReader, escritor: IndexWriter, id: Field, titulo: Field, texto: Field }
fn montar(indice: &Index) {
    indice.tokenizers().register("pt", TextAnalyzer::builder(SimpleTokenizer::default()).filter(RemoveLongFilter::limit(60)).filter(LowerCaser).filter(AsciiFoldingFilter).build());
}
impl Tantivy {
    fn termo(&self, campo: Field, t: &str, comeco: bool, erros: u8) -> Box<dyn Query> {
        let termo = Term::from_field_text(campo, t);
        let exata: Box<dyn Query> = Box::new(TermQuery::new(termo.clone(), IndexRecordOption::WithFreqs));
        if !comeco && erros == 0 { return exata }
        let solta: Box<dyn Query> = if comeco { Box::new(FuzzyTermQuery::new_prefix(termo, erros, true)) } else { Box::new(FuzzyTermQuery::new(termo, erros, true)) };
        Box::new(BooleanQuery::new(vec![(Occur::Should, exata), (Occur::Should, Box::new(BoostQuery::new(solta, 0.5)))]))
    }
    fn consulta(&self, termos: &[&str], comeco: bool, com_erros: bool) -> BooleanQuery {
        BooleanQuery::new(termos.iter().enumerate().map(|(i, t)| {
            let (comeco, erros) = (comeco && i == termos.len() - 1, if com_erros { tolerancia(t.len()) as u8 } else { 0 });
            let em = |campo, peso| (Occur::Should, Box::new(BoostQuery::new(self.termo(campo, t, comeco, erros), peso)) as Box<dyn Query>);
            (Occur::Must, Box::new(BooleanQuery::new(vec![em(self.titulo, 4.0), em(self.texto, 1.0)])) as Box<dyn Query>)
        }).collect())
    }
    fn procurar(&self, q: &BooleanQuery, limite: usize) -> Vec<Achado> {
        let s = self.leitor.searcher();
        let melhores = s.search(q, &TopDocs::with_limit(limite).order_by_score()).unwrap();
        let mut trechos = SnippetGenerator::create(&s, q, self.texto).unwrap();
        trechos.set_max_num_chars(110);
        melhores.into_iter().map(|(_, onde)| {
            let d: TantivyDocument = s.doc(onde).unwrap();
            Achado { id: d.get_first(self.id).and_then(|v| v.as_u64()).unwrap() as u32, trecho: trechos.snippet_from_doc(&d).fragment().to_string() }
        }).collect()
    }
}
impl Motor for Tantivy {
    const NOME: &'static str = "tantivy";
    fn criar(pasta: &Path, notas: &[Nota]) {
        let mut e = Schema::builder();
        let texto = || TextOptions::default().set_stored().set_indexing_options(TextFieldIndexing::default().set_tokenizer("pt").set_index_option(IndexRecordOption::WithFreqsAndPositions));
        let (id, titulo, corpo) = (e.add_u64_field("id", INDEXED | STORED | FAST), e.add_text_field("titulo", texto()), e.add_text_field("texto", texto()));
        let indice = Index::create_in_dir(pasta, e.build()).unwrap();
        montar(&indice);
        let mut w: IndexWriter = indice.writer(256_000_000).unwrap();
        for n in notas { w.add_document(doc!(id => n.id as u64, titulo => n.titulo.as_str(), corpo => n.texto.as_str())).unwrap(); }
        w.commit().unwrap();
        w.wait_merging_threads().unwrap();
    }
    fn abrir(pasta: &Path) -> Self {
        let indice = Index::open_in_dir(pasta).unwrap();
        montar(&indice);
        let campo = |n: &str| indice.schema().get_field(n).unwrap();
        let (id, titulo, texto) = (campo("id"), campo("titulo"), campo("texto"));
        Self { leitor: indice.reader_builder().reload_policy(ReloadPolicy::Manual).try_into().unwrap(), escritor: indice.writer_with_num_threads(1, 20_000_000).unwrap(), id, titulo, texto }
    }
    fn buscar(&self, consulta: &str, limite: usize) -> Vec<Achado> {
        let q = simples(consulta);
        let termos: Vec<&str> = separar(&q).collect();
        if termos.is_empty() { return vec![] }
        let r = self.procurar(&self.consulta(&termos, true, false), limite);
        if !r.is_empty() || termos.iter().all(|t| tolerancia(t.len()) == 0) { return r }
        self.procurar(&self.consulta(&termos, false, true), limite)
    }
    fn atualizar(&mut self, n: &Nota) {
        self.escritor.delete_term(Term::from_field_u64(self.id, n.id as u64));
        self.escritor.add_document(doc!(self.id => n.id as u64, self.titulo => n.titulo.as_str(), self.texto => n.texto.as_str())).unwrap();
        self.escritor.commit().unwrap();
        self.leitor.reload().unwrap();
    }
    fn conferir(&self) -> Result<(), String> {
        let ruins = self.escritor.index().validate_checksum().map_err(|e| e.to_string())?;
        if ruins.is_empty() { Ok(()) } else { Err(format!("{ruins:?}")) }
    }
    fn terminar(self) { self.escritor.wait_merging_threads().unwrap() }
}
fn main() { busca::medir::principal::<Tantivy>() }
