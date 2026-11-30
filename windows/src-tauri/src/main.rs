// App do Pradaria para Windows (Tauri 2 + WebView2, o Edge que já vem no Windows 10/11).
// Fica leve (poucos MB) porque não leva um navegador inteiro dentro. Abre o jogo do site numa janela própria,
// sem barra de endereço, com a placa de vídeo forte (notebook com duas placas usa a melhor) e sem limite de GPU.
// O jogo fica guardado no computador pelo service worker do site: depois da primeira vez abre sem internet,
// e se atualiza sozinho quando tem internet (é o mesmo jogo do site, sempre na versão nova).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

const SITE: &str = "pradaria.pages.dev";

// roda em toda página da janela, antes do jogo: tira o jeito de navegador (menu do botão direito,
// imprimir, procurar...) e abre fora os links que não são do jogo
const INICIO: &str = r#"(function () {
  if (window.__pradariaApp) return; window.__pradariaApp = 1;
  window.__PRADARIA_VERSAO = '__VERSAO__';
  addEventListener('contextmenu', function (e) {
    var t = e.target;
    if (!(t && t.closest && t.closest('input,textarea,[contenteditable="true"]'))) e.preventDefault();
  }, true);
  addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase();
    if ((e.ctrlKey && 'pfgjuh'.indexOf(k) >= 0 && k.length === 1) || e.key === 'F3' || e.key === 'F7' || e.key === 'BrowserBack' || e.key === 'BrowserForward') e.preventDefault();
  }, true);
  addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a || a.hasAttribute('download')) return;
    try {
      var u = new URL(a.href, location.href);
      if (u.host !== location.host && a.target === '_blank') { e.preventDefault(); location.href = u.href; }
    } catch (x) {}
  }, true);
})();"#;

fn navegacao_do_jogo(u: &tauri::Url) -> bool {
    let host = u.host_str().unwrap_or("");
    match u.scheme() {
        "about" | "data" | "blob" | "tauri" => true,
        "https" => host == SITE || host == "tauri.localhost",
        "http" => host == "tauri.localhost",
        _ => false,
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            // abriu de novo pelo ícone: traz a janela que já está aberta
            if let Some(w) = app.get_webview_window("principal") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        // os links do jogo são tratados abaixo (on_navigation / on_new_window), não pelo script do plugin
        .plugin(tauri_plugin_opener::Builder::new().open_js_links_on_click(false).build())
        .setup(|app| {
            let versao = app.package_info().version.to_string();
            let mut args = String::from(
                "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection \
                 --ignore-gpu-blocklist --enable-gpu-rasterization --enable-zero-copy \
                 --force_high_performance_gpu --autoplay-policy=no-user-gesture-required \
                 --disable-renderer-backgrounding --disable-background-timer-throttling",
            );
            // só no teste automático (GitHub Actions): deixa o teste controlar a janela do jogo
            if let Ok(p) = std::env::var("PRADARIA_DEPURAR") {
                if p.chars().all(|c| c.is_ascii_digit()) {
                    args.push_str(&format!(" --remote-debugging-port={}", p));
                }
            }
            let agente = format!(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0 PradariaWindows/{}",
                versao
            );
            let fora = app.handle().clone();
            let fora_janela = app.handle().clone();
            WebviewWindowBuilder::new(app, "principal", WebviewUrl::App("index.html".into()))
                .title("Pradaria")
                .inner_size(1280.0, 760.0)
                .min_inner_size(800.0, 500.0)
                .maximized(true)
                .user_agent(&agente)
                .additional_browser_args(&args)
                .initialization_script(&INICIO.replace("__VERSAO__", &versao))
                .on_navigation(move |u| {
                    if navegacao_do_jogo(u) {
                        return true;
                    }
                    // link de fora do jogo (loja, rede social...): abre no navegador do computador
                    if matches!(u.scheme(), "http" | "https" | "mailto") {
                        let _ = fora.opener().open_url(u.as_str(), None::<&str>);
                    }
                    false
                })
                // target="_blank" / window.open (ex.: "Informações para pais"): sem isto o WebView2 só ignora o clique.
                // Abre no navegador do computador e não cria janela nova dentro do app.
                .on_new_window(move |u, _| {
                    if matches!(u.scheme(), "http" | "https" | "mailto") {
                        let _ = fora_janela.opener().open_url(u.as_str(), None::<&str>);
                    }
                    tauri::webview::NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("não deu para abrir o Pradaria");
}
