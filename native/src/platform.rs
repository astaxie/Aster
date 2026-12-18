//! Native controls owned by the GPUI event loop. Call only on the UI thread.
use std::{cell::RefCell, path::Path, sync::Once};

use anyhow::{Result, bail};
use base64::{Engine, engine::general_purpose::STANDARD};
use global_hotkey::{GlobalHotKeyEvent, GlobalHotKeyManager, HotKeyState, hotkey::HotKey};
use raw_window_handle::HasWindowHandle;
#[cfg(any(target_os = "macos", target_os = "windows"))]
use raw_window_handle::RawWindowHandle;
use rfd::{FileDialog, MessageButtons, MessageDialog, MessageDialogResult, MessageLevel};
use serde_json::{Value, json};
use tray_icon::{
    Icon, MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent,
    menu::{CheckMenuItem, IsMenuItem, Menu, MenuEvent, MenuItem, PredefinedMenuItem, Submenu},
};
#[cfg(any(target_os = "macos", target_os = "windows"))]
use tray_icon::{dpi::LogicalPosition, menu::ContextMenu};

thread_local! {
    static TRAY: RefCell<Option<TrayIcon>> = const { RefCell::new(None) };
    static SHORTCUTS: RefCell<Option<GlobalHotKeyManager>> = const { RefCell::new(None) };
}

#[cfg(target_os = "macos")]
fn dock(msg: &Value) -> Result<Value> {
    use objc2::{AnyThread, MainThreadMarker};
    use objc2_app_kit::{NSApplication, NSImage};
    use objc2_foundation::{NSData, NSString};
    let main = MainThreadMarker::new().ok_or_else(|| anyhow::anyhow!("Expected UI thread"))?;
    let app = NSApplication::sharedApplication(main);
    if let Some(badge) = msg["badge"].as_str() {
        app.dockTile()
            .setBadgeLabel(Some(&NSString::from_str(badge)));
    }
    if let Some(encoded) = text(msg, "icon").strip_prefix("data:image/png;base64,") {
        let bytes = NSData::with_bytes(&STANDARD.decode(encoded)?);
        if let Some(icon) = NSImage::initWithData(NSImage::alloc(), &bytes) {
            // SAFETY: the image is held for the duration of the AppKit call on the UI thread.
            unsafe {
                app.setApplicationIconImage(Some(&icon));
            }
        }
    }
    Ok(Value::Null)
}

#[cfg(target_os = "macos")]
fn file_icon(path: &str) -> Result<Value> {
    use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep, NSWorkspace};
    use objc2_foundation::{NSDictionary, NSString};
    let icon = NSWorkspace::sharedWorkspace().iconForFile(&NSString::from_str(path));
    let bitmap = icon
        .TIFFRepresentation()
        .and_then(|data| NSBitmapImageRep::imageRepWithData(&data))
        .ok_or_else(|| anyhow::anyhow!("Could not load system icon"))?;
    // SAFETY: an empty property dictionary contains no untyped AppKit values.
    let png = unsafe {
        bitmap.representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::new())
    }
    .ok_or_else(|| anyhow::anyhow!("Could not encode system icon"))?;
    Ok(json!(format!(
        "data:image/png;base64,{}",
        STANDARD.encode(png.to_vec())
    )))
}

fn shortcut(msg: &Value) -> Result<Value> {
    let key: HotKey = text(msg, "shortcut").parse()?;
    SHORTCUTS.with_borrow_mut(|state| {
        if state.is_none() {
            *state = Some(GlobalHotKeyManager::new()?);
        }
        let manager = state.as_ref().unwrap();
        if msg["register"] == true {
            manager.register(key)?;
        } else {
            manager.unregister(key)?;
        }
        Ok(json!(key.id()))
    })
}

#[cfg(target_os = "macos")]
fn displays() -> Option<Vec<Value>> {
    use objc2::MainThreadMarker;
    use objc2_app_kit::NSScreen;
    use objc2_foundation::{NSNumber, NSRect, NSString};

    let screens = NSScreen::screens(MainThreadMarker::new()?);
    let primary = screens.firstObject()?.frame();
    // AppKit uses a bottom-left origin. Desktop bounds start at the primary screen's top left.
    let top = primary.origin.y + primary.size.height;
    let bounds = |rect: NSRect| {
        json!({
            "x": rect.origin.x, "y": top - rect.origin.y - rect.size.height,
            "width": rect.size.width, "height": rect.size.height,
        })
    };
    let key = NSString::from_str("NSScreenNumber");
    screens.iter().map(|screen| {
        let number = screen.deviceDescription().objectForKey(&key)?;
        let id = number.downcast_ref::<NSNumber>()?.unsignedIntValue();
        let frame = screen.frame();
        Some(json!({
            "id": id, "scaleFactor": screen.backingScaleFactor(),
            "bounds": bounds(frame), "workArea": bounds(screen.visibleFrame()),
            "size": {"width": frame.size.width, "height": frame.size.height},
        }))
    }).collect()
}

#[cfg(target_os = "macos")]
fn observe_system(respond: impl Fn(Value) + Send + Sync + Clone + 'static) {
    use block2::RcBlock;
    use objc2::runtime::{NSObject, NSObjectProtocol};
    use objc2_app_kit::NSWorkspace;
    use objc2_foundation::{
        NSDistributedNotificationCenter, NSNotification, NSNotificationCenter, NSOperationQueue, NSString,
    };
    use std::ptr::NonNull;

    static SETUP: Once = Once::new();
    SETUP.call_once(|| {
        let workspace = NSWorkspace::sharedWorkspace().notificationCenter();
        let distributed = NSDistributedNotificationCenter::defaultCenter();
        let application = NSNotificationCenter::defaultCenter();
        let main_queue = NSOperationQueue::mainQueue();
        let send_displays = {
            let send = respond.clone();
            move || send(json!({"type": "displays", "displays": displays()}))
        };
        let update = send_displays.clone();
        let changed = RcBlock::new(move |_: NonNull<NSNotification>| update());
        for (center, name) in [
            (&application, "NSApplicationDidChangeScreenParametersNotification"),
            (&workspace, "NSWorkspaceActiveSpaceDidChangeNotification"),
            (&workspace, "NSWorkspaceDidWakeNotification"),
        ] {
            // SAFETY: the centers retain the block, and NSScreen is queried on the main queue.
            unsafe {
                center.addObserverForName_object_queue_usingBlock(
                    Some(&NSString::from_str(name)), None, Some(&main_queue), &changed,
                );
            }
        }
        send_displays();
        let notifications: &[(&NSNotificationCenter, &str, &str)] = &[
            (&workspace, "NSWorkspaceWillSleepNotification", "suspend"),
            (&workspace, "NSWorkspaceDidWakeNotification", "resume"),
            (&workspace, "NSWorkspaceWillPowerOffNotification", "shutdown"),
            (&distributed, "com.apple.screenIsLocked", "lock-screen"),
            (&distributed, "com.apple.screenIsUnlocked", "unlock-screen"),
            (&workspace, "NSWorkspaceDidActivateApplicationNotification", "workspace"),
            (&workspace, "NSWorkspaceDidTerminateApplicationNotification", "workspace"),
        ];
        for &(center, name, event) in notifications {
            let send = respond.clone();
            let observer = RcBlock::new(move |note: NonNull<NSNotification>| {
                if event == "workspace" {
                    // SAFETY: the notification is borrowed only within its delivery block.
                    let info = unsafe { note.as_ref() }.userInfo();
                    if let Some(app) = info.and_then(|dict| dict.objectForKey(&NSString::from_str("NSWorkspaceApplicationKey"))) {
                        let Some(app) = app.downcast_ref::<NSObject>() else { return; };
                        let Ok(description) = app.description().downcast::<NSString>() else { return; };
                        let description = description.to_string();
                        send(json!({"type":"workspace", "name":name, "info":{"NSWorkspaceApplicationKey":description}}));
                    }
                } else {
                    send(json!({"type":"power", "event":event}));
                }
            });
            // SAFETY: notification centers retain this sendable block for the app's lifetime.
            unsafe { center.addObserverForName_object_queue_usingBlock(Some(&NSString::from_str(name)), None, None, &observer); }
        }
    });
}

fn text<'a>(object: &'a Value, key: &str) -> &'a str {
    object[key].as_str().unwrap_or_default()
}

fn array(value: &Value) -> &[Value] {
    value.as_array().map(Vec::as_slice).unwrap_or_default()
}

fn choose_paths(msg: &Value) -> Value {
    let options = &msg["options"];
    let has = |name: &str| array(&options["properties"]).iter().any(|p| p == name);
    let mut dialog = FileDialog::new()
        .set_title(text(options, "title"))
        .set_can_create_directories(has("createDirectory") || msg["save"] == true);
    if let Some(default_path) = options["defaultPath"].as_str() {
        let path = Path::new(default_path);
        if path.is_dir() {
            dialog = dialog.set_directory(path);
        } else {
            if let Some(parent) = path.parent().filter(|p| p.is_dir()) {
                dialog = dialog.set_directory(parent);
            }
            if let Some(name) = path.file_name() {
                dialog = dialog.set_file_name(name.to_string_lossy());
            }
        }
    }
    for filter in array(&options["filters"]) {
        let extensions: Vec<_> = array(&filter["extensions"])
            .iter()
            .filter_map(Value::as_str)
            .collect();
        dialog = dialog.add_filter(text(filter, "name"), &extensions);
    }
    let paths = match (
        msg["save"] == true,
        has("openDirectory"),
        has("multiSelections"),
    ) {
        (true, _, _) => dialog.save_file().into_iter().collect(),
        #[cfg(target_os = "macos")]
        (_, true, true) if has("openFile") => dialog.pick_files_or_folders().unwrap_or_default(),
        #[cfg(target_os = "macos")]
        (_, true, false) if has("openFile") => dialog.pick_file_or_folder().into_iter().collect(),
        (_, true, true) => dialog.pick_folders().unwrap_or_default(),
        (_, true, false) => dialog.pick_folder().into_iter().collect(),
        (_, false, true) => dialog.pick_files().unwrap_or_default(),
        _ => dialog.pick_file().into_iter().collect(),
    };
    json!(paths)
}

fn message_box(options: &Value) -> Result<Value> {
    let labels: Vec<_> = array(&options["buttons"])
        .iter()
        .filter_map(Value::as_str)
        .collect();
    let cancel = options["cancelId"]
        .as_u64()
        .map(|n| n as usize)
        .unwrap_or(labels.len().saturating_sub(1));
    let default = options["defaultId"].as_u64().unwrap_or(0) as usize;
    let mut choices: Vec<usize> = (0..labels.len()).collect();
    if default < labels.len() {
        choices.swap(0, default);
    }
    let buttons = match choices.as_slice() {
        [] => MessageButtons::Ok,
        [a] => MessageButtons::OkCustom(labels[*a].into()),
        [a, b] => MessageButtons::OkCancelCustom(labels[*a].into(), labels[*b].into()),
        [a, b, c] => MessageButtons::YesNoCancelCustom(
            labels[*a].into(),
            labels[*b].into(),
            labels[*c].into(),
        ),
        _ => bail!("Native confirmation dialog supports up to three actions"),
    };
    let mut description = text(options, "message").to_owned();
    if let Some(detail) = options["detail"].as_str().filter(|s| !s.is_empty()) {
        description.push_str("\n\n");
        description.push_str(detail);
    }
    let result = MessageDialog::new()
        .set_title(text(options, "title"))
        .set_description(description)
        .set_buttons(buttons)
        .set_level(match text(options, "type") {
            "warning" => MessageLevel::Warning,
            "error" => MessageLevel::Error,
            _ => MessageLevel::Info,
        })
        .show();
    let response = match result {
        MessageDialogResult::Custom(label) => {
            labels.iter().position(|v| *v == label).unwrap_or(cancel)
        }
        MessageDialogResult::Ok | MessageDialogResult::Yes => choices.first().copied().unwrap_or(0),
        MessageDialogResult::No => choices.get(1).copied().unwrap_or(cancel),
        MessageDialogResult::Cancel => cancel,
    };
    Ok(json!(response))
}

fn item(value: &Value) -> Result<Box<dyn IsMenuItem>> {
    let label = value["label"].as_str();
    let enabled = value["enabled"] != false;
    let id = text(value, "key");
    if value["type"] == "separator" {
        return Ok(Box::new(PredefinedMenuItem::separator()));
    }
    if let Some(items) = value["submenu"].as_array() {
        let submenu = Submenu::new(label.unwrap_or_default(), enabled);
        for child in items {
            submenu.append(item(child)?.as_ref())?;
        }
        return Ok(Box::new(submenu));
    }
    if value["checked"].is_boolean() {
        return Ok(Box::new(CheckMenuItem::with_id(
            id,
            label.unwrap_or_default(),
            enabled,
            value["checked"] == true,
            None,
        )));
    }
    if enabled {
        let predefined = match text(value, "role") {
            "minimize" => Some(PredefinedMenuItem::minimize(label)),
            "close" => Some(PredefinedMenuItem::close_window(label)),
            "cut" => Some(PredefinedMenuItem::cut(label)),
            "copy" => Some(PredefinedMenuItem::copy(label)),
            "paste" => Some(PredefinedMenuItem::paste(label)),
            "selectAll" => Some(PredefinedMenuItem::select_all(label)),
            _ => None,
        };
        if let Some(action) = predefined {
            return Ok(Box::new(action));
        }
    }
    Ok(Box::new(MenuItem::with_id(
        id,
        label.unwrap_or_default(),
        enabled,
        None,
    )))
}

fn popup(msg: &Value, window: Option<&gpui_kit::Window>) -> Result<()> {
    let menu = Menu::new();
    for child in array(&msg["items"]) {
        menu.append(item(child)?.as_ref())?;
    }
    if msg["tray"] == true {
        TRAY.with_borrow(|tray| {
            if let Some(tray) = tray {
                tray.set_menu(Some(Box::new(menu)));
                tray.show_menu();
            }
        });
        return Ok(());
    }
    let Some(window) = window else {
        bail!("Missing menu owner")
    };
    #[cfg(any(target_os = "macos", target_os = "windows"))]
    let point = msg["x"]
        .as_f64()
        .zip(msg["y"].as_f64())
        .map(|(x, y)| LogicalPosition::new(x, y).into());
    // SAFETY: the GPUI Window is borrowed for the synchronous popup on the main thread.
    match HasWindowHandle::window_handle(window)?.as_raw() {
        #[cfg(target_os = "macos")]
        RawWindowHandle::AppKit(handle) => unsafe {
            menu.show_context_menu_for_nsview(handle.ns_view.as_ptr(), point);
            Ok(())
        },
        #[cfg(target_os = "windows")]
        RawWindowHandle::Win32(handle) => unsafe {
            menu.show_context_menu_for_hwnd(handle.hwnd.get(), point);
            Ok(())
        },
        _ => bail!("No native popup adapter for this window"),
    }
}

fn install_handlers(respond: impl Fn(Value) + Send + Sync + Clone + 'static) {
    static SETUP: Once = Once::new();
    SETUP.call_once(|| {
        let keys = respond.clone();
        GlobalHotKeyEvent::set_event_handler(Some(move |event: GlobalHotKeyEvent| {
            if event.state == HotKeyState::Pressed {
                keys(json!({"type":"shortcut-pressed", "key":event.id}));
            }
        }));
        let send = respond.clone();
        MenuEvent::set_event_handler(Some(move |event: MenuEvent| {
            send(json!({"type":"menu-selected", "key": event.id.0}));
        }));
        TrayIconEvent::set_event_handler(Some(move |event| {
            if let TrayIconEvent::Click {
                button,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let event = if button == MouseButton::Right {
                    "right-click"
                } else {
                    "click"
                };
                respond(json!({"type":"tray-event", "event":event}));
            }
        }));
    });
}

fn tray(msg: &Value) -> Result<()> {
    TRAY.with_borrow_mut(|tray| {
        match text(msg, "action") {
            "create" => {
                let icon = Icon::from_rgba(
                    STANDARD.decode(text(msg, "rgba"))?,
                    msg["width"].as_u64().unwrap_or_default() as u32,
                    msg["height"].as_u64().unwrap_or_default() as u32,
                )?;
                *tray = Some(
                    TrayIconBuilder::new()
                        .with_icon(icon)
                        .with_icon_as_template(msg["template"] == true)
                        .with_menu_on_left_click(false)
                        .with_menu_on_right_click(false)
                        .build()?,
                );
            }
            "tooltip" => {
                if let Some(icon) = tray {
                    icon.set_tooltip(Some(text(msg, "text")))?;
                }
            }
            "destroy" => *tray = None,
            _ => bail!("Unknown tray action"),
        }
        Ok(())
    })
}

pub fn handle(
    msg: &Value,
    respond: impl Fn(Value) + Send + Sync + Clone + 'static,
    window: Option<&gpui_kit::Window>,
) -> bool {
    let result = match text(msg, "type") {
        #[cfg(target_os = "macos")]
        "observe-system" => {
            observe_system(respond.clone());
            Ok(Value::Null)
        }
        #[cfg(target_os = "macos")]
        "observe-file-drag" => crate::file_drag::observe(msg, respond.clone()),
        #[cfg(target_os = "macos")]
        "dock" => dock(msg),
        #[cfg(target_os = "macos")]
        "file-icon" => file_icon(text(msg, "file")),
        #[cfg(not(target_os = "macos"))]
        "file-icon" => Err(anyhow::anyhow!("Native file icon lookup unavailable")),
        "shortcut" => {
            install_handlers(respond.clone());
            shortcut(msg)
        }
        "file-dialog" => Ok(choose_paths(msg)),
        "message-box" => message_box(&msg["options"]),
        "menu-popup" => {
            install_handlers(respond.clone());
            popup(msg, window).map(|_| Value::Null)
        }
        "tray" => {
            install_handlers(respond.clone());
            tray(msg).map(|_| Value::Null)
        }
        "notification" => {
            let mut note = notify_rust::Notification::new();
            note.summary(text(msg, "title"))
                .body(text(msg, "body"))
                .appname("Aster");
            if msg["persistent"] == true {
                note.timeout(notify_rust::Timeout::Never);
            }
            note.show()
                .map(|_| Value::Null)
                .map_err(anyhow::Error::from)
        }
        _ => return false,
    };
    if let Some(request) = msg["request"].as_u64() {
        respond(match result {
            Ok(value) => json!({"type":"result", "request":request, "value":value}),
            Err(error) => json!({"type":"result", "request":request, "error":error.to_string()}),
        });
    } else if let Err(error) = result {
        eprintln!("[Platform] {error}");
    }
    true
}
