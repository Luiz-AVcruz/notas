//! Um teclado ABNT2 e um mouse de teste. Lê comandos na entrada e responde "ok" quando o KWin os recebeu:
//! `m x y` move, `b 1|0` aperta ou solta, `k tecla 1|0`, `t tecla [tecla...]` toca, `r passos` rola.
//! Só funciona numa tela virtual criada para teste, que aceita este tipo de cliente. A de quem usa o computador recusa.
use std::io::BufRead;
use wayland_client::globals::{GlobalListContents, registry_queue_init};
use wayland_client::protocol::wl_registry;
use wayland_client::{Connection, Dispatch, QueueHandle};
use wayland_protocols_plasma::fake_input::client::org_kde_kwin_fake_input::{self, OrgKdeKwinFakeInput};

struct Nada;
impl Dispatch<wl_registry::WlRegistry, GlobalListContents> for Nada {
    fn event(_: &mut Self, _: &wl_registry::WlRegistry, _: wl_registry::Event, _: &GlobalListContents, _: &Connection, _: &QueueHandle<Self>) {}
}
impl Dispatch<OrgKdeKwinFakeInput, ()> for Nada {
    fn event(_: &mut Self, _: &OrgKdeKwinFakeInput, _: org_kde_kwin_fake_input::Event, _: &(), _: &Connection, _: &QueueHandle<Self>) {}
}
/// Código da tecla num teclado ABNT2 e se precisa de Shift.
fn tecla(nome: &str) -> Option<(u32, bool)> {
    const SOZINHAS: &[(&str, u32)] = &[
        ("F2", 60), ("F11", 87), ("Escape", 1), ("minus", 12), ("equal", 13), ("BackSpace", 14), ("Tab", 15), ("dead_acute", 26), ("bracketleft", 27), ("Return", 28), ("ctrl", 29), ("ccedilla", 39), ("dead_tilde", 40),
        ("apostrophe", 41), ("shift", 42), ("bracketright", 43), ("comma", 51), ("period", 52), ("semicolon", 53), ("alt", 56), ("space", 57), ("backslash", 86), ("slash", 89),
        ("Home", 102), ("Up", 103), ("Prior", 104), ("Left", 105), ("Right", 106), ("End", 107), ("Down", 108), ("Next", 109), ("Delete", 111),
    ];
    const COM_SHIFT: &[(&str, u32)] = &[
        ("exclam", 2), ("at", 3), ("numbersign", 4), ("dollar", 5), ("percent", 6), ("dead_diaeresis", 7), ("ampersand", 8), ("asterisk", 9), ("parenleft", 10), ("parenright", 11), ("underscore", 12), ("plus", 13),
        ("dead_grave", 26), ("braceleft", 27), ("Ccedilla", 39), ("dead_circumflex", 40), ("quotedbl", 41), ("braceright", 43), ("less", 51), ("greater", 52), ("colon", 53), ("bar", 86), ("question", 89),
    ];
    if let Some(t) = SOZINHAS.iter().find(|t| t.0 == nome) { return Some((t.1, false)) }
    if let Some(t) = COM_SHIFT.iter().find(|t| t.0 == nome) { return Some((t.1, true)) }
    let c = nome.chars().next().filter(|_| nome.chars().count() == 1)?;
    let minuscula = c.to_ascii_lowercase();
    for (inicio, fila) in [(2, "1234567890"), (16, "qwertyuiop"), (30, "asdfghjkl"), (44, "zxcvbnm")] {
        if let Some(i) = fila.find(minuscula) { return Some((inicio + i as u32, c.is_ascii_uppercase())) }
    }
    None
}
fn main() {
    let tela = std::env::var("WAYLAND_DISPLAY").unwrap_or_default();
    assert!(tela.starts_with("notas-teste"), "sem tela de teste");
    let conexao = Connection::connect_to_env().expect("sem Wayland");
    let (globais, mut fila) = registry_queue_init::<Nada>(&conexao).unwrap();
    let maos: OrgKdeKwinFakeInput = globais.bind(&fila.handle(), 4..=4, ()).expect("esta tela não aceita gestos de teste");
    maos.authenticate("notas-teste".into(), "teste automático".into());
    fila.roundtrip(&mut Nada).unwrap();
    for linha in std::io::stdin().lock().lines().map_while(Result::ok) {
        let p: Vec<&str> = linha.split_whitespace().collect();
        match p.as_slice() {
            ["m", x, y] => maos.pointer_motion_absolute(x.parse().unwrap(), y.parse().unwrap()),
            ["b", estado] => maos.button(272, estado.parse().unwrap()),
            ["r", passos] => maos.axis(0, 15.0 * passos.parse::<f64>().unwrap()),
            ["k", nome, estado] => if let Some((t, _)) = tecla(nome) { maos.keyboard_key(t, estado.parse().unwrap()) } else { eprintln!("tecla desconhecida: {nome}") },
            ["t", combinacoes @ ..] => for c in combinacoes {
                let mut nomes: Vec<&str> = c.split('+').collect();
                let Some((codigo, shift)) = nomes.pop().and_then(tecla) else { eprintln!("tecla desconhecida: {c}"); continue };
                if shift && !nomes.contains(&"shift") { nomes.push("shift") }
                let modos: Vec<u32> = nomes.iter().filter_map(|n| tecla(n)).map(|t| t.0).collect();
                for m in &modos { maos.keyboard_key(*m, 1) }
                maos.keyboard_key(codigo, 1);
                maos.keyboard_key(codigo, 0);
                for m in modos.iter().rev() { maos.keyboard_key(*m, 0) }
            },
            _ => eprintln!("não entendi: {linha}"),
        }
        fila.roundtrip(&mut Nada).unwrap(); // o KWin já recebeu tudo
        println!("ok");
    }
}
