use crate::{host::Host, protocol::Protocols};
use anyhow::{Context, Result, ensure};
use gpui_kit::{App, Window};
use gpui_webview::WebView;
use serde_json::{Value, json};
use std::{borrow::Cow, fs, path::Path};
use url::Url;
use wry::{NewWindowResponse, PageLoadEvent, PermissionKind, PermissionResponse, WebViewBuilder};

const MAIN_PAGES: &[&str] = &[
    "",
    "index.html",
    "desktop-companion.html",
    "companion-composer.html",
    "companion-screenshot.html",
];

fn local_page(root: &Path, dev: Option<&str>, url: &Url) -> Option<String> {
    if let Some(origin) = dev.and_then(|value| Url::parse(value).ok()) {
        if matches!(origin.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"))
            && url.origin() == origin.origin()
        {
            return Some(url.path().strip_prefix('/')?.to_string());
        }
    }
    let file = url.to_file_path().ok()?.canonicalize().ok()?;
    (file.parent()? == root.join("dist").canonicalize().ok()?)
        .then(|| file.file_name().unwrap().to_string_lossy().into_owned())
}

fn bootstrap(
    host: &Host,
    preload: &str,
    page: Option<&str>,
    url: &Url,
    token: &str,
) -> Result<String> {
    let name = Path::new(preload)
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("");
    let allowed = match name {
        "preload.js" => page.is_some_and(|p| MAIN_PAGES.contains(&p)),
        "wordPanelPreload.js" => page == Some("word-panel.html"),
        "appQuitConfirmationPreload.js" => {
            url.host_str() == Some("aster-document.localhost")
                && (url.scheme() == "aster-document" || cfg!(windows) && url.scheme() == "http")
        }
        "agentBrowserCredentialPreload.js"
        | "manualCredentialCapturePreload.js"
        | "browserAnnotationPreload.js" => matches!(url.scheme(), "http" | "https"),
        _ => false,
    };
    if !allowed {
        return Ok(String::new());
    }
    // Resolve only fixed build outputs, never a path supplied by a page or a plugin.
    let source = fs::read_to_string(host.root.join("dist-desktop").join(name))?;
    let expected = json!(url.as_str().split('#').next().unwrap());
    Ok(format!(
        r#"(() => {{
        if (window !== top || location.href.split('#')[0] !== {expected}) return;
        const post = window.ipc.postMessage.bind(window.ipc);
        const stringify = JSON.stringify;
        const postToHost = payload => post(stringify(["{token}",payload]));
        const listenToHost = callback => Object.defineProperty(window, '__asterReceive', {{value:callback}});
        {source}
    }})();"#
    ))
}

// Wry's evaluation callback only observes the immediate result. Return the
// settled value of an expression through a one-shot, view-bound reply instead.
pub fn evaluate(web: &wry::WebView, msg: &Value) -> Result<()> {
    let script = msg["script"]
        .as_str()
        .context("Missing script")?
        .trim()
        .trim_end_matches(';');
    let ticket = msg["ticket"]
        .as_str()
        .context("Missing evaluation ticket")?;
    uuid::Uuid::parse_str(ticket)?;
    let source = format!(
        r#"(() => {{
        const reply = data => window.ipc.postMessage(JSON.stringify(["eval:{ticket}",data]));
        (async () => (
            {script}
        ))().then(value => reply({{value}}))
          .catch(error => reply({{error:String(error)}}));
    }})()"#
    );
    web.evaluate_script(&source)?;
    Ok(())
}

pub fn build(
    host: Host,
    protocols: &Protocols,
    msg: &Value,
    window: &mut Window,
    cx: &mut App,
) -> Result<WebView> {
    let id = msg["id"].as_u64().context("No window id")?;
    let navigation = msg["navigation"].as_u64();
    let original = msg["url"].as_str().context("No URL")?.to_owned();
    let mut url = Url::parse(&original)?;
    // Packaged installations with existing drafts must keep the same WebView origin.
    let ui_scheme = if msg["legacyUiOrigin"] == true {
        "lobster-ui"
    } else {
        "aster-ui"
    };
    let page = local_page(&host.root, host.dev_url.as_deref(), &url);
    // WebKit's IPC delegate builds an HTTP URI from the frame URL. Opaque
    // data: URLs cannot be represented there. Scope each HTML document to
    // one random path on a separate, unprivileged WebView protocol.
    let mut document = None;
    if url.scheme() == "data"
        && let Some((media, body)) = url.path().split_once(',')
        && media
            .split(';')
            .next()
            .is_some_and(|mime| mime.eq_ignore_ascii_case("text/html"))
    {
        use base64::{Engine, engine::general_purpose::STANDARD};
        let bytes = percent_encoding::percent_decode_str(body).collect::<Vec<_>>();
        document = Some(if media.to_ascii_lowercase().ends_with(";base64") {
            STANDARD.decode(bytes)?
        } else {
            bytes
        });
        let scheme = if cfg!(windows) {
            "http"
        } else {
            "aster-document"
        };
        url = Url::parse(&format!(
            "{scheme}://aster-document.localhost/{}",
            uuid::Uuid::new_v4()
        ))?;
    }
    if let Some(page) = &page
        && url.scheme() == "file"
    {
        let origin = if cfg!(windows) {
            format!("http://{ui_scheme}.localhost/")
        } else {
            format!("{ui_scheme}://localhost/")
        };
        let mut target = Url::parse(&origin)?;
        target.set_path(page);
        target.set_query(url.query());
        target.set_fragment(url.fragment());
        url = target;
    }
    ensure!(
        !matches!(url.scheme(), "javascript" | "vbscript"),
        "Invalid page URL"
    );
    let token = uuid::Uuid::new_v4().to_string();
    let preload = msg["preload"].as_str().unwrap_or_default();
    let script = bootstrap(
        &host,
        if preload.ends_with("appQuitConfirmationPreload.js") && document.is_none() {
            ""
        } else {
            preload
        },
        page.as_deref(),
        &url,
        &token,
    )?;
    let enabled = !script.is_empty();
    let main = enabled && page.as_deref().is_some_and(|p| MAIN_PAGES.contains(&p));
    let drag = (main && crate::window::has_drag_regions(msg))
        .then(|| crate::window::drag_handler(window, cx));
    let partition = msg["partition"].as_str().unwrap_or_default();
    let use_page_url =
        msg["child"] == true && matches!(url.scheme(), "http" | "https") && page.is_none();
    let mut builder = WebViewBuilder::new()
        .with_url(url.as_str())
        // The inactive companion needs the initial press to start a drag or click.
        .with_accept_first_mouse(main && msg["acceptFirstMouse"] == true)
        .with_incognito(page.is_none() && !partition.starts_with("persist:"));
    if let Some(html) = document {
        let path = url.path().to_owned();
        builder = builder.with_custom_protocol("aster-document".into(), move |_, request| {
            let found = request.uri().path() == path;
            wry::http::Response::builder()
                .status(if found { 200 } else { 404 })
                .header("Content-Type", "text/html; charset=utf-8")
                .header("Cache-Control", "no-store")
                .body(Cow::Owned(if found { html.clone() } else { Vec::new() }))
                .unwrap()
        });
    }
    if msg["transparent"] == true {
        builder = builder.with_transparent(true);
    }
    if let Some(agent) = msg["userAgent"].as_str() {
        builder = builder.with_user_agent(agent);
    }
    #[cfg(target_os = "macos")]
    if partition.starts_with("persist:") {
        use wry::WebViewBuilderExtDarwin;
        builder = builder.with_data_store_identifier(
            *uuid::Uuid::new_v5(&uuid::Uuid::NAMESPACE_URL, partition.as_bytes()).as_bytes(),
        );
    }
    if page.is_some() {
        let csp = msg["csp"]
            .as_str()
            .or_else(|| msg["csp"][0].as_str())
            .map(str::to_owned);
        builder = protocols.register(builder, host.clone(), csp, ui_scheme);
    }
    let ipc = host.clone();
    let popup = host.clone();
    let navigate = host.clone();
    let loaded = host.clone();
    let expected = url.to_string();
    let builder = builder.with_initialization_script(script)
        .with_permission_handler(move |kind| if main && matches!(kind, PermissionKind::Microphone) { PermissionResponse::Default } else { PermissionResponse::Deny })
        .with_ipc_handler(move |req| {
            let Ok((key, body)) = serde_json::from_str::<(String,Value)>(req.body()) else { return };
            if let Some(ticket) = key.strip_prefix("eval:") {
                ipc.send(json!({"type":"eval-result", "id":id, "ticket":ticket, "value":body["value"], "error":body["error"]}));
                return;
            }
            if !enabled || key != token { return; }
            if body["kind"] == "window-drag-start" {
                if let Some(start) = &drag { start(); }
                return;
            }
            if !body["channel"].is_string() || !body["args"].is_array() { return; }
            let mut call = json!({"type":"ipc", "id":id, "channel":body["channel"], "args":body["args"]});
            if let Some(number) = body["call"].as_u64() { call["call"] = number.into(); }
            ipc.send(call);
        })
        .with_new_window_req_handler(move |url, _| {
            popup.send(json!({"type":"event","id":id,"event":"window-open","url":url,"navigation":navigation}));
            NewWindowResponse::Deny
        })
        .with_navigation_handler(move |target| {
            if target.split('#').next() == expected.split('#').next() { return true; }
            navigate.send(json!({"type":"event","id":id,"event":"will-navigate","url":target,"navigation":navigation}));
            false
        })
        .with_document_title_changed_handler(move |title| host.send(json!({"type":"event","id":id,"event":"page-title-updated","title":title,"navigation":navigation})))
        .with_on_page_load_handler(move |event, target| {
            if matches!(event, PageLoadEvent::Finished) && (target != "about:blank" || original == target) {
                let url = if use_page_url { target.as_str() } else { original.as_str() };
                loaded.send(json!({"type":"event","id":id,"event":"did-finish-load","url":url,"navigation":navigation}));
            }
        });
    Ok(WebView::build(builder, window, cx)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn trusted_pages_require_same_loopback_origin_and_exact_path() {
        let root = Path::new(".");
        let dev = Some("http://localhost:5175/");
        for (target, allowed) in [
            ("http://localhost:5175/", true),
            ("http://localhost:5175/index.html?t=1", true),
            ("http://localhost:5176/", false),
            ("https://example.com/index.html", false),
            ("http://localhost:5175/files/index.html", false),
        ] {
            let page = local_page(root, dev, &Url::parse(target).unwrap());
            assert_eq!(
                page.as_deref().is_some_and(|p| MAIN_PAGES.contains(&p)),
                allowed
            );
        }
    }
}
