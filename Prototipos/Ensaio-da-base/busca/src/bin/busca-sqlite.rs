//! SQLite com FTS5: notas e índice no mesmo arquivo, gravados na mesma transação.
use busca::palavras::{Vocabulario, separar, simples};
use busca::{Achado, Motor, corpus::Nota};
use rusqlite::{Connection, params};
use std::path::Path;
use std::sync::OnceLock;

struct Sqlite { c: Connection, vocabulario: OnceLock<Vocabulario> }
fn conectar(pasta: &Path) -> Connection {
    let c = Connection::open(pasta.join("notas.sqlite")).unwrap();
    c.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA mmap_size=1073741824; PRAGMA cache_size=-32000; PRAGMA temp_store=MEMORY;").unwrap();
    c
}
impl Sqlite {
    fn procurar(&self, expressao: &str, limite: usize) -> Vec<Achado> {
        let mut s = self.c.prepare_cached("SELECT rowid, snippet(busca, -1, '', '', '…', 16) FROM busca WHERE busca MATCH ?1 AND rank MATCH 'bm25(4.0, 1.0)' ORDER BY rank LIMIT ?2").unwrap();
        s.query_map(params![expressao, limite as i64], |l| Ok(Achado { id: l.get(0)?, trecho: l.get(1)? })).unwrap().map(Result::unwrap).collect()
    }
}
impl Motor for Sqlite {
    const NOME: &'static str = "sqlite";
    fn criar(pasta: &Path, notas: &[Nota]) {
        let mut c = conectar(pasta);
        c.execute_batch("CREATE TABLE notas(id INTEGER PRIMARY KEY, titulo TEXT NOT NULL, texto TEXT NOT NULL);
            CREATE VIRTUAL TABLE busca USING fts5(titulo, texto, content='notas', content_rowid='id', tokenize='unicode61 remove_diacritics 2', prefix='2 3');
            CREATE VIRTUAL TABLE vocabulario USING fts5vocab(busca, 'row');
            CREATE TRIGGER entra AFTER INSERT ON notas BEGIN INSERT INTO busca(rowid, titulo, texto) VALUES (new.id, new.titulo, new.texto); END;
            CREATE TRIGGER sai AFTER DELETE ON notas BEGIN INSERT INTO busca(busca, rowid, titulo, texto) VALUES ('delete', old.id, old.titulo, old.texto); END;
            CREATE TRIGGER muda AFTER UPDATE ON notas BEGIN INSERT INTO busca(busca, rowid, titulo, texto) VALUES ('delete', old.id, old.titulo, old.texto); INSERT INTO busca(rowid, titulo, texto) VALUES (new.id, new.titulo, new.texto); END;").unwrap();
        let t = c.transaction().unwrap();
        { let mut s = t.prepare("INSERT INTO notas VALUES (?1, ?2, ?3)").unwrap(); for n in notas { s.execute(params![n.id, n.titulo, n.texto]).unwrap(); } }
        t.commit().unwrap();
        c.execute_batch("INSERT INTO busca(busca) VALUES ('optimize'); PRAGMA wal_checkpoint(TRUNCATE);").unwrap();
    }
    fn abrir(pasta: &Path) -> Self { Self { c: conectar(pasta), vocabulario: OnceLock::new() } }
    fn buscar(&self, consulta: &str, limite: usize) -> Vec<Achado> {
        let q = simples(consulta);
        let termos: Vec<&str> = separar(&q).collect();
        let Some((ultimo, antes)) = termos.split_last() else { return vec![] };
        let r = self.procurar(&format!("{} \"{ultimo}\"*", antes.iter().map(|t| format!("\"{t}\"")).collect::<Vec<_>>().join(" ")), limite);
        if !r.is_empty() { return r }
        let v = self.vocabulario.get_or_init(|| { let mut s = self.c.prepare("SELECT term, doc FROM vocabulario").unwrap(); Vocabulario(s.query_map([], |l| Ok((l.get(0)?, l.get(1)?))).unwrap().map(Result::unwrap).collect()) });
        let mut mudou = false;
        let grupos: Vec<String> = termos.iter().map(|t| { let p = v.parecidas(t, 6); mudou |= !p.is_empty(); format!("({})", std::iter::once(*t).chain(p).map(|t| format!("\"{t}\"")).collect::<Vec<_>>().join(" OR ")) }).collect();
        if mudou { self.procurar(&grupos.join(" AND "), limite) } else { r }
    }
    fn atualizar(&mut self, n: &Nota) {
        self.c.prepare_cached("UPDATE notas SET titulo = ?2, texto = ?3 WHERE id = ?1").unwrap().execute(params![n.id, n.titulo, n.texto]).unwrap();
    }
    fn conferir(&self) -> Result<(), String> {
        let banco: String = self.c.query_row("PRAGMA integrity_check", [], |l| l.get(0)).map_err(|e| e.to_string())?;
        if banco != "ok" { return Err(banco) }
        self.c.execute("INSERT INTO busca(busca, rank) VALUES ('integrity-check', 1)", []).map(|_| ()).map_err(|e| format!("índice: {e}"))
    }
}
fn main() { busca::medir::principal::<Sqlite>() }
