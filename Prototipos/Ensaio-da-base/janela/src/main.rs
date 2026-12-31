//! A mesma página do protótipo dentro de um aplicativo em Rust, sem Node e sem abrir porta de rede.
use nucleo::acervo::{Acervo, Pedido};
use nucleo::medir::Medicao;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::{WebviewUrl, WebviewWindowBuilder, http};

/// Diferenças do WebKitGTK 2.54 em relação ao Chromium e ao Firefox, resolvidas num lugar só.
const AJUSTES: &str = r#"
  // enviar um Blob por um protocolo próprio congela a página; em bytes, funciona
  { const enviar = window.fetch; window.fetch = async (url, op) => enviar(url, op?.body instanceof Blob ? { ...op, body: await op.body.arrayBuffer() } : op) }
  // a tecla escreve onde está a seleção de texto, mesmo com o foco em outro lugar; aqui, texto só entra onde está o foco
  addEventListener('beforeinput', (e) => { if (!e.target.contains(document.activeElement)) e.preventDefault() }, true)
"#;
const CADENCIA: &str = r#"
  // conta, de tempos em tempos, quantos quadros por segundo o motor desenha no monitor em que a janela está
  addEventListener('load', () => {
    const medir = () => {
      let n = 0, inicio
      const passo = (t) => {
        inicio ??= t
        if (t - inicio < 1000) { n++; return requestAnimationFrame(passo) }
        const titulo = document.title
        document.title = `cadencia:${Math.round((n * 1000) / (t - inicio))}`
        setTimeout(() => { if (document.title.startsWith('cadencia:')) document.title = titulo }, 60)
        setTimeout(medir, 2000)
      }
      requestAnimationFrame(passo)
    }
    setTimeout(medir, 2500)
  })
"#;

/// Mostra no título e no terminal quantos quadros por segundo a página desenha, e em que monitor.
fn titulo_com_cadencia(janela: tauri::WebviewWindow, titulo: String) {
    static ULTIMO: Mutex<(String, u32, String)> = Mutex::new((String::new(), 0, String::new()));
    let mut ultimo = ULTIMO.lock().unwrap();
    match titulo.strip_prefix("cadencia:").map(|n| n.parse::<u32>().unwrap_or(0)) {
        None => ultimo.0 = titulo,
        Some(n) => {
            let monitor = monitor_da(&janela);
            if n.abs_diff(ultimo.1) > 4 || monitor != ultimo.2 { println!("{n} quadros por segundo · {monitor}") }
            (ultimo.1, ultimo.2) = (n, monitor);
        }
    }
    let _ = janela.set_title(&if ultimo.1 > 0 { format!("{} · {} quadros por segundo", ultimo.0, ultimo.1) } else { ultimo.0.clone() });
}
#[cfg(target_os = "linux")]
fn monitor_da(janela: &tauri::WebviewWindow) -> String {
    use gtk::prelude::*;
    let monitor = janela.gtk_window().ok().and_then(|j| j.window()).and_then(|w| w.display().monitor_at_window(&w));
    monitor.map_or("monitor desconhecido".into(), |m| format!("{}, que trabalha a {:.0} Hz", m.model().unwrap_or("monitor sem nome".into()), m.refresh_rate() as f32 / 1000.))
}
#[cfg(not(target_os = "linux"))]
fn monitor_da(_: &tauri::WebviewWindow) -> String { "monitor".into() }

/// O motor prefere desenhar perto de 60 quadros por segundo e, num monitor de 165 Hz, fica em 82. Desligada a opção, ele segue o monitor.
#[cfg(target_os = "linux")]
fn seguir_o_monitor(ajustes: &webkit2gtk::Settings) -> bool {
    use webkit2gtk_sys as ffi;
    use webkit2gtk::glib::translate::ToGlibPtr;
    let mut desligou = false;
    // SAFETY: a lista é nossa até o unref, e cada opção só é usada enquanto a lista existe
    unsafe {
        let lista = ffi::webkit_settings_get_all_features();
        for i in 0..ffi::webkit_feature_list_get_length(lista) {
            let opcao = ffi::webkit_feature_list_get(lista, i);
            if std::ffi::CStr::from_ptr(ffi::webkit_feature_get_identifier(opcao)) == c"PreferPageRenderingUpdatesNear60FPS" {
                ffi::webkit_settings_set_feature_enabled(ajustes.to_glib_none().0, opcao, 0);
                desligou = ffi::webkit_settings_get_feature_enabled(ajustes.to_glib_none().0, opcao) == 0;
            }
        }
        ffi::webkit_feature_list_unref(lista);
    }
    desligou
}

/// A página salva o que falta e então fecha a janela. Se ela não responder, quem usa decide.
fn salvar_antes_de_fechar(janela: &tauri::WebviewWindow) {
    use std::sync::atomic::{AtomicBool, Ordering};
    let j = janela.clone();
    let perguntando = Arc::new(AtomicBool::new(false));
    janela.on_window_event(move |evento| {
        let tauri::WindowEvent::CloseRequested { api, .. } = evento else { return };
        api.prevent_close();
        if perguntando.load(Ordering::Relaxed) { return }
        let ouviu = Arc::new(AtomicBool::new(false));
        let (resposta, vazia) = (ouviu.clone(), j.clone());
        let _ = j.eval_with_callback("(() => { if (!window.__fechar) return false; window.__fechar(); return true })()", move |r| {
            resposta.store(true, Ordering::Relaxed);
            // As notas nem chegaram a abrir, então não há o que salvar.
            if r == "false" { let _ = vazia.destroy(); }
        });
        let (espera, perguntando) = (j.clone(), perguntando.clone());
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(3));
            if ouviu.load(Ordering::Relaxed) || perguntando.swap(true, Ordering::Relaxed) { return }
            let dona = espera.clone();
            let _ = espera.run_on_main_thread(move || perguntar_se_fecha(&dona, perguntando));
        });
    });
}

/// O motor não entrega à página um arquivo solto na janela. Aqui se sabe também o caminho dele, que é o que um vídeo precisa para continuar onde está.
fn receber_arquivos(janela: &tauri::WebviewWindow) {
    let j = janela.clone();
    janela.on_window_event(move |evento| {
        let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, position }) = evento else { return };
        let caminhos: Vec<_> = paths.iter().map(|p| p.to_string_lossy()).collect();
        let Ok(caminhos) = serde_json::to_string(&caminhos) else { return };
        let _ = j.eval(format!("window.__soltarArquivos?.({caminhos}, {}, {})", position.x, position.y));
    });
}

/// Feita fora da página, que está travada. Enquanto não houver resposta, a janela continua aberta.
#[cfg(target_os = "linux")]
fn perguntar_se_fecha(janela: &tauri::WebviewWindow, perguntando: Arc<std::sync::atomic::AtomicBool>) {
    use gtk::prelude::*;
    let portugues = ["LC_ALL", "LC_MESSAGES", "LANG"].iter().find_map(|v| std::env::var(v).ok().filter(|v| !v.is_empty())).is_some_and(|v| v.starts_with("pt"));
    let [pergunta, detalhe, esperar, fechar] = if portugues {
        ["O Notas não está respondendo", "As últimas alterações podem não ter sido salvas. Se você esperar, ele ainda pode terminar de salvar.", "Esperar", "Fechar sem salvar"]
    } else {
        ["Notas is not responding", "Your latest changes may not be saved. If you wait, it may still finish saving.", "Wait", "Close without saving"]
    };
    let dona = janela.gtk_window().ok();
    let caixa = gtk::MessageDialog::new(dona.as_ref(), gtk::DialogFlags::DESTROY_WITH_PARENT, gtk::MessageType::Warning, gtk::ButtonsType::None, pergunta);
    caixa.set_secondary_text(Some(detalhe));
    caixa.add_button(fechar, gtk::ResponseType::Close);
    caixa.add_button(esperar, gtk::ResponseType::Cancel);
    caixa.set_default_response(gtk::ResponseType::Cancel);
    let janela = janela.clone();
    caixa.connect_response(move |caixa, resposta| {
        perguntando.store(false, std::sync::atomic::Ordering::Relaxed);
        // SAFETY: nada mais usa a caixa depois da resposta
        unsafe { caixa.destroy() }
        if resposta == gtk::ResponseType::Close { let _ = janela.destroy(); }
    });
    caixa.show_all();
}
#[cfg(not(target_os = "linux"))]
fn perguntar_se_fecha(_: &tauri::WebviewWindow, perguntando: Arc<std::sync::atomic::AtomicBool>) {
    perguntando.store(false, std::sync::atomic::Ordering::Relaxed);
}

fn main() {
    let mut app = tauri::Builder::default();
    // Com NOTAS_URL, as notas são do servidor. Abrir também o acervo do ensaio faria a janela depender da pasta em que foi compilada.
    if std::env::var_os("NOTAS_URL").is_none() {
        let ensaio = Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "/.."));
        let pasta = |variavel: &str, padrao: &str| std::env::var(variavel).map_or_else(|_| ensaio.join(padrao), PathBuf::from);
        let acervo = Acervo::abrir(pasta("NOTAS_DADOS", "dados"), pasta("NOTAS_PAGINA", "pagina"), pasta("NOTAS_FONTES", "pagina/fonts"), Some(&pasta("NOTAS_EXEMPLO", "exemplo")));
        let acervo = Arc::new(acervo.expect("não consegui abrir o acervo"));
        let medicao = Arc::new(Medicao::do_ambiente());

        app = app.register_asynchronous_uri_scheme_protocol("notas", move |_, req, responder| {
            let (acervo, medicao) = (acervo.clone(), medicao.clone());
            tauri::async_runtime::spawn_blocking(move || {
                let (partes, corpo) = req.into_parts();
                let cabecalho = |nome: &str| partes.headers.get(nome).and_then(|v| v.to_str().ok()).map(String::from);
                let p = Pedido {
                    de_fora: false, // só a página do Notas alcança este protocolo
                    metodo: partes.method.to_string(),
                    caminho: partes.uri.path().to_string(),
                    consulta: partes.uri.query().unwrap_or("").to_string(),
                    x_notas: cabecalho("x-notas"),
                    faixa: cabecalho("range"),
                    corpo,
                };
                let r = medicao.atender(&p).unwrap_or_else(|| medicao.pagina(acervo.atender(&p), &p));
                let mut resposta = http::Response::builder().status(r.codigo).header("content-type", r.tipo);
                for (nome, valor) in r.extras { resposta = resposta.header(nome, valor) }
                responder.respond(resposta.body(r.corpo).unwrap());
            });
        });
    }
    app
        .setup(|app| {
            // NOTAS_DE_USO: a janela em que se estuda, sem a contagem de quadros no título
            let uso = std::env::var_os("NOTAS_DE_USO").is_some();
            let teste = std::env::var_os("NOTAS_TELA_DE_TESTE").is_some();
            // NOTAS_URL abre a página por um servidor local, para comparar com o protocolo próprio.
            let url = match std::env::var("NOTAS_URL") {
                Ok(u) => WebviewUrl::External(u.parse()?),
                Err(_) => WebviewUrl::CustomProtocol("notas://localhost/".parse()?),
            };
            // NOTAS_PONTE: endereço de onde os testes automáticos comandam a página.
            let ponte = std::env::var("NOTAS_PONTE").map(|p| include_str!("ponte.js").replace("PONTE", &p)).unwrap_or_default();
            let mut janela = WebviewWindowBuilder::new(app, "notas", url);
            // NOTAS_PERFIL: pasta própria para o que o motor guarda, para testes ao mesmo tempo não disputarem os mesmos arquivos
            if let Ok(perfil) = std::env::var("NOTAS_PERFIL") { janela = janela.data_directory(perfil.into()) }
            let janela = if uso {
                janela.title("Notas").inner_size(1500., 960.).on_document_title_changed(|j, t| { let _ = j.set_title(&t); }).on_new_window(|url, _| {
                    // link de fora abre no navegador
                    if matches!(url.scheme(), "http" | "https") { let _ = std::process::Command::new("xdg-open").arg(url.as_str()).spawn(); }
                    tauri::webview::NewWindowResponse::Deny
                })
            } else {
                janela.initialization_script(CADENCIA).title("Notas · ensaio").on_document_title_changed(titulo_com_cadencia).inner_size(1280., 860.)
            };
            // Na janela de uso, mover, minimizar, maximizar e fechar ficam na faixa das abas, desenhada pela página.
            let janela = if uso { janela.initialization_script("window.__notasSemBorda = true") } else { janela };
            let janela = janela.initialization_script(AJUSTES).initialization_script(ponte).decorations(!teste && !uso).fullscreen(teste).build()?;
            #[cfg(target_os = "linux")]
            janela.with_webview(|v| {
                use webkit2gtk::glib::prelude::*;
                use webkit2gtk::{PermissionRequestExt, SettingsExt, UserMediaPermissionRequest, WebViewExt};
                let v = v.inner();
                if let Some(s) = WebViewExt::settings(&v) {
                    // NOTAS_COM_LIMITE deixa como o motor vem, para comparar
                    let livre = std::env::var_os("NOTAS_COM_LIMITE").is_none() && seguir_o_monitor(&s);
                    println!("limite de quadros do motor: {}", if livre { "desligado" } else { "ligado" });
                    s.set_enable_media_stream(true); // sem isto, a página não enxerga o microfone
                    s.set_enable_mock_capture_devices(std::env::var_os("NOTAS_MIC_FALSO").is_some());
                }
                v.connect_permission_request(|_, pedido| {
                    // colar pelo menu do botão direito lê a área de transferência
                    if pedido.is::<UserMediaPermissionRequest>() || pedido.type_().name() == "WebKitClipboardPermissionRequest" { pedido.allow() } else { pedido.deny() }
                    true
                });
            })?;
            if uso { salvar_antes_de_fechar(&janela) }
            receber_arquivos(&janela);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("não consegui abrir a janela");
}
