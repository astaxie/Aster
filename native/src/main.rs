#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]
mod capture;
#[cfg(target_os = "macos")]
mod file_drag;
mod host;
mod page;
mod platform;
mod protocol;
mod window;

use anyhow::{Context as _, Result, bail};
use gpui_kit::*;
use gpui_webview::WebView;
use host::Host;
use protocol::Protocols;
use serde_json::{Value, json};
use std::collections::HashMap;

struct Surface {
    page: Option<Entity<WebView>>,
    children: HashMap<u64, ChildView>,
}
struct ChildView {
    page: Entity<WebView>,
    bounds: Bounds<Pixels>,
    visible: bool,
}

impl Render for Surface {
    fn render(&mut self, _: &mut Window, _: &mut Context<Self>) -> impl IntoElement {
        let mut root = div().relative().size_full().children(self.page.clone());
        for child in self.children.values().filter(|c| c.visible) {
            let bounds = child.bounds;
            root = root.child(
                div()
                    .absolute()
                    .left(bounds.origin.x)
                    .top(bounds.origin.y)
                    .w(bounds.size.width)
                    .h(bounds.size.height)
                    .child(child.page.clone()),
            );
        }
        root
    }
}

fn bounds(value: &Value) -> Bounds<Pixels> {
    let pixel = |key: &str, default: f64| px(value[key].as_f64().unwrap_or(default) as f32);
    Bounds::new(
        point(pixel("x", 0.), pixel("y", 0.)),
        size(pixel("width", 1100.), pixel("height", 750.)),
    )
}

fn make_page(
    msg: &Value,
    host: Host,
    protocols: &Protocols,
    window: &mut Window,
    cx: &mut App,
) -> Result<Entity<WebView>> {
    let view = page::build(host, protocols, msg, window, cx)?;
    Ok(cx.new(|_| view))
}

#[derive(Clone)]
struct Entry {
    handle: AnyWindowHandle,
    surface: Entity<Surface>,
    page: Entity<WebView>,
    partition: Value,
    parent: Option<u64>,
}

#[derive(Default)]
struct Desktop {
    views: HashMap<u64, Entry>,
    protocols: Protocols,
    detached: HashMap<u64, Value>,
}

impl Desktop {
    async fn open(&mut self, msg: Value, host: Host, cx: &mut AsyncApp) -> Result<()> {
        let id = msg["id"].as_u64().context("Missing window id")?;
        let partition = msg["partition"].clone();
        if msg["child"] == true {
            let Some(parent) = msg["parentId"].as_u64() else {
                self.detached.insert(id, msg);
                return Ok(());
            };
            let owner = self.views.get(&parent).context("No parent window")?;
            let entity = owner.handle.update(cx, |_, window, cx| {
                let page = make_page(&msg, host, &self.protocols, window, cx)?;
                owner.surface.update(cx, |surface, cx| {
                    surface.children.insert(
                        id,
                        ChildView {
                            page: page.clone(),
                            bounds: bounds(&msg),
                            visible: msg["visible"] == true,
                        },
                    );
                    cx.notify();
                });
                Ok::<_, anyhow::Error>(page)
            })??;
            self.views.insert(
                id,
                Entry {
                    page: entity,
                    partition,
                    parent: Some(parent),
                    ..owner.clone()
                },
            );
            return Ok(());
        }
        if let Some(existing) = self.views.get_mut(&id) {
            existing.page = existing.handle.update(cx, |_, window, cx| {
                let page = make_page(&msg, host, &self.protocols, window, cx)?;
                existing.surface.update(cx, |surface, cx| {
                    surface.page = Some(page.clone());
                    cx.notify();
                });
                Ok::<_, anyhow::Error>(page)
            })??;
            return Ok(());
        }
        let visible = msg["visible"] == true;
        let options = WindowOptions {
            #[cfg(target_os = "macos")]
            kind: if msg["windowType"] == "panel" || msg["focusable"] == false {
                WindowKind::PopUp
            } else {
                WindowKind::Normal
            },
            window_background: if msg["transparent"] == true {
                WindowBackgroundAppearance::Transparent
            } else {
                WindowBackgroundAppearance::Opaque
            },
            window_bounds: Some(if msg["maximized"] == true {
                WindowBounds::Maximized(bounds(&msg))
            } else {
                WindowBounds::Windowed(bounds(&msg))
            }),
            show: visible,
            focus: visible && msg["focusable"] != false,
            is_resizable: msg["resizable"] != false,
            is_movable: msg["movable"] != false,
            app_owns_titlebar_drag: window::has_drag_regions(&msg),
            window_min_size: Some(size(
                px(msg["minWidth"].as_f64().unwrap_or(1.) as f32),
                px(msg["minHeight"].as_f64().unwrap_or(1.) as f32),
            )),
            titlebar: (msg["frame"] != false).then(|| TitlebarOptions {
                title: Some(msg["title"].as_str().unwrap_or("Aster").to_string().into()),
                appears_transparent: msg["titleBarStyle"] == "hiddenInset"
                    || msg["titleBarStyle"] == "hidden",
                ..Default::default()
            }),
            ..Default::default()
        };
        let protocols = self.protocols.clone();
        let (handle,surface) = cx.update(|cx| gpui_kit::open_window(options,cx,move |window,cx| {
            window::configure(window, cx, &msg);
            let close = host.clone();
            window.on_window_should_close(cx,move |_,_| { close.send(json!({"type":"event","id":id,"event":"close"})); false });
            let page = make_page(&msg,host.clone(),&protocols,window,cx).map_err(|error| eprintln!("[GPUI] {error:#}")).ok();
            cx.new(|cx| {
                #[cfg(target_os = "macos")]
                if msg["trackHover"] == true {
                    let hover = host.clone();
                    let monitor = window::track_hover(window, move |entered| {
                        hover.send(json!({"type":"event","id":id,"event":if entered {"mouse-enter"} else {"mouse-leave"}}));
                    });
                    cx.on_release(move |_, _| drop(monitor)).detach();
                }
                let focus = host.clone();
                cx.observe_window_activation(window, move |_,window,_| {
                    focus.send(json!({"type":"event","id":id,"event":if window.is_window_active() {"focus"} else {"blur"}}));
                }).detach();
                cx.observe_window_bounds(window,move |_,window,_| {
                    host.send(json!({"type":"event","id":id,"event":"bounds","bounds":window::bounds(window)}));
                }).detach();
                Surface { page,children:HashMap::new() }
            })
        })).await?;
        let page = cx
            .update(|cx| surface.read(cx).page.clone())
            .context("Failed to construct WebView")?;
        self.views.insert(
            id,
            Entry {
                handle,
                surface,
                page,
                partition,
                parent: None,
            },
        );
        Ok(())
    }

    async fn dispatch(&mut self, msg: Value, host: Host, cx: &mut AsyncApp) -> Result<()> {
        let id = msg["id"].as_u64().unwrap_or_default();
        let action = msg["action"].as_str().unwrap_or_default();
        let value = &msg["value"];
        let kind = msg["type"].as_str().unwrap_or_default();
        match kind {
            "open" => return self.open(msg, host, cx).await,
            "protocol" => {
                if let Some(scheme) = msg["scheme"].as_str()
                    && !self.protocols.schemes.iter().any(|s| s == scheme)
                {
                    self.protocols.schemes.push(scheme.to_owned());
                }
            }
            "protocol-response" => self.protocols.reply(&msg),
            "app" if action == "focus" => cx.update(|cx| cx.activate(msg["steal"] == true)),
            "storage" => {
                if action == "clear" {
                    for view in self
                        .views
                        .values()
                        .filter(|v| v.partition == msg["partition"])
                    {
                        cx.update(|cx| view.page.read(cx).raw().clear_all_browsing_data())?;
                    }
                }
                host.send(json!({"type":"result","request":msg["request"]}));
            }
            "window" if action == "attach" && self.detached.contains_key(&id) => {
                let mut pending = self.detached.remove(&id).unwrap();
                pending["parentId"] = value["parentId"].clone();
                pending["visible"] = value["visible"].clone();
                return self.open(pending, host, cx).await;
            }
            "window" if action == "close" => {
                self.detached.remove(&id);
                if let Some(entry) = self.views.remove(&id) {
                    if entry.parent.is_some() {
                        entry.surface.update(cx, |s, cx| {
                            s.children.remove(&id);
                            cx.notify();
                        });
                    } else {
                        self.views.retain(|_, v| v.parent != Some(id));
                        entry
                            .handle
                            .update(cx, |_, window, _| window.remove_window())?;
                    }
                }
            }
            "window" | "reply" | "deliver" | "eval" | "capture" => {
                let Some(entry) = self.views.get(&id) else {
                    if msg["request"].is_number() {
                        bail!("Window unavailable");
                    }
                    return Ok(());
                };
                entry.handle.update(cx, |_, window, cx| -> Result<()> {
                    let page = entry.page.read(cx).handle();
                    let web = page.raw();
                    match kind {
                        "reply" | "deliver" => web.evaluate_script(&format!(
                            "window.__asterReceive?.(JSON.parse({}));void 0",
                            json!(msg.to_string())
                        ))?,
                        "capture" => capture::capture(web, &msg, host.clone())?,
                        "eval" => page::evaluate(web, &msg)?,
                        _ if entry.parent.is_some()
                            && matches!(
                                action,
                                "bounds" | "hide" | "show" | "detach" | "attach"
                            ) =>
                        {
                            entry.surface.update(cx, |surface, cx| {
                                if let Some(child) = surface.children.get_mut(&id) {
                                    if action == "bounds" {
                                        child.bounds = bounds(value);
                                    } else {
                                        child.visible = action == "show"
                                            || action == "attach" && value["visible"] == true;
                                    }
                                    let _ = child.page.read(cx).set_visible(child.visible);
                                    cx.notify();
                                }
                            });
                        }
                        _ if entry.parent.is_none()
                            && window::handle(window, cx, action, value) => {}
                        _ => match action {
                            "focus" | "show" | "raise" | "restore" => {
                                window.activate_window();
                                web.focus()?;
                            }
                            "hide" => hide(window),
                            "minimize" => window.minimize_window(),
                            "maximize" | "unmaximize"
                                if window.is_maximized() != (action == "maximize") =>
                            {
                                window.zoom_window()
                            }
                            "fullscreen" if window.is_fullscreen() != (value == true) => {
                                window.toggle_fullscreen()
                            }
                            "title" => window.set_window_title(value.as_str().unwrap_or_default()),
                            "bounds" => window.resize(bounds(value).size),
                            "zoom" => web.zoom(value.as_f64().unwrap_or(1.))?,
                            "stop" => web.evaluate_script("window.stop()")?,
                            "invalidate" => window.refresh(),
                            #[cfg(debug_assertions)]
                            "devtools" => web.open_devtools(),
                            _ => {}
                        },
                    }
                    if matches!(action, "maximize" | "unmaximize" | "restore" | "minimize") {
                        host.send(json!({"type":"event","event":action,"id":id}));
                    }
                    Ok(())
                })??;
            }
            _ => {
                let respond = move |result| host.send(result);
                let handled = if let Some(view) = self.views.get(&id) {
                    view.handle.update(cx, |_, window, _| {
                        platform::handle(&msg, respond, Some(window))
                    })?
                } else {
                    platform::handle(&msg, respond, None)
                };
                if !handled && msg["request"].is_number() {
                    bail!("Unsupported GPUI operation: {kind}");
                }
            }
        }
        Ok(())
    }
}

#[cfg(target_os = "macos")]
fn hide(window: &Window) {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    if let Ok(handle) = HasWindowHandle::window_handle(window)
        && let RawWindowHandle::AppKit(handle) = handle.as_raw()
    {
        // The AppKit handle is valid on this UI thread for the duration of the update.
        let view = unsafe { &*handle.ns_view.as_ptr().cast::<objc2_app_kit::NSView>() };
        if let Some(window) = view.window() {
            window.orderOut(None);
        }
    }
}
#[cfg(not(target_os = "macos"))]
fn hide(window: &Window) {
    window.minimize_window();
}

fn main() -> Result<()> {
    #[cfg(windows)]
    unsafe {
        std::env::set_var("GPUI_DISABLE_DIRECT_COMPOSITION", "true");
    }
    #[cfg(target_os = "linux")]
    let app = gpui_kit::platform::linux(WindowingModes::X11);
    #[cfg(not(target_os = "linux"))]
    let app = gpui_kit::application();
    let (host, incoming, mut child) = Host::launch()?;
    let urls = host.clone();
    app.on_open_urls(move |list| {
        for url in list {
            urls.send(json!({"type":"app","event":"open-url","url":url}));
        }
    });
    let reopen = host.clone();
    app.on_reopen(move |_| reopen.send(json!({"type":"app","event":"activate"})));
    app.with_assets(gpui_kit::assets::Assets).with_quit_mode(QuitMode::Explicit).run(move |cx| {
        gpui_kit::init(cx);
        cx.spawn(async move |cx| {
            let mut desktop = Desktop::default();
            while let Ok(msg) = incoming.recv().await {
                let kind = msg["type"].as_str().unwrap_or_default().to_owned();
                if kind == "quit" { break; }
                let request = msg["request"].clone();
                let id = msg["id"].clone();
                if let Err(error) = desktop.dispatch(msg,host.clone(),cx).await {
                    eprintln!("[GPUI] {kind}: {error:#}");
                    if kind == "open" {
                        host.send(json!({"type":"event","id":id,"event":"did-fail-load","error":error.to_string()}));
                    } else if request.is_number() {
                        host.send(json!({"type":"result","request":request,"error":error.to_string()}));
                    }
                }
            }
            cx.update(|cx| cx.quit());
        }).detach();
    });
    if child.try_wait()?.is_none() {
        child.kill()?;
    }
    child.wait()?;
    Ok(())
}
