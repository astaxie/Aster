use gpui_kit::{App, Styled, Window, base::Root, transparent_black};
use serde_json::{Value, json};
use std::path::Path;

pub fn has_drag_regions(msg: &Value) -> bool {
    msg["child"] != true
        && msg["movable"] != false
        && msg["preload"]
            .as_str()
            .is_some_and(|path| Path::new(path).ends_with("preload.js"))
}

#[cfg(target_os = "macos")]
pub(crate) use mac::track_hover;

#[cfg(target_os = "macos")]
pub fn drag_handler(window: &Window, _: &App) -> impl Fn() + 'static {
    let monitor = mac::DragMonitor::install(window);
    move || {
        if let Some(monitor) = &monitor {
            monitor.start();
        }
    }
}

#[cfg(not(target_os = "macos"))]
pub fn drag_handler(window: &Window, cx: &App) -> impl Fn() + 'static {
    let cx = window.to_async(cx);
    move || {
        // Leave WebView event dispatch before entering the native window move loop.
        cx.spawn(async |cx| {
            let _ = cx.update(|window, _| {
                if window.is_fullscreen() {
                    return;
                }
                #[cfg(windows)]
                start_windows_drag(window);
                #[cfg(not(windows))]
                window.start_window_move();
            });
        })
        .detach();
    }
}

// GPUI's Windows backend delegates moves to caption hit testing. WebView2 receives
// the original press in its child HWND, so forward a caption press to the parent.
#[cfg(windows)]
fn start_windows_drag(window: &Window) {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    use windows_sys::Win32::{
        Foundation::POINT,
        UI::{
            Input::KeyboardAndMouse::{GetAsyncKeyState, ReleaseCapture, VK_LBUTTON},
            WindowsAndMessaging::{GetCursorPos, HTCAPTION, PostMessageW, WM_NCLBUTTONDOWN},
        },
    };
    let Ok(handle) = HasWindowHandle::window_handle(window) else {
        return;
    };
    let RawWindowHandle::Win32(handle) = handle.as_raw() else {
        return;
    };
    let mut point = POINT::default();
    // SAFETY: GPUI owns this HWND throughout the UI-thread update. The LPARAM
    // contains signed screen coordinates, including on monitors left of primary.
    unsafe {
        if GetAsyncKeyState(VK_LBUTTON as i32) >= 0 || GetCursorPos(&mut point) == 0 {
            return;
        }
        let position = (point.x as u16 as isize) | ((point.y as u16 as isize) << 16);
        ReleaseCapture();
        PostMessageW(
            handle.hwnd.get() as _,
            WM_NCLBUTTONDOWN,
            HTCAPTION as _,
            position,
        );
    }
}

#[cfg(target_os = "macos")]
fn position_buttons(window: &Window, value: &Value) {
    use gpui_kit::{point, px};

    if let (Some(x), Some(y)) = (value["x"].as_f64(), value["y"].as_f64()) {
        window.set_traffic_light_position(point(px(x as f32), px(y as f32)));
    }
}

#[cfg(not(target_os = "macos"))]
fn position_buttons(_: &Window, _: &Value) {}

pub fn configure(window: &Window, cx: &mut App, msg: &Value) {
    if msg["transparent"] == true {
        // GPUI Kit mounts its themed root after the window builder returns.
        window.defer(cx, |window, cx| {
            Root::update(window, cx, |root, _, cx| {
                root.style().background = Some(transparent_black().into());
                cx.notify();
            });
        });
    }
    position_buttons(window, &msg["trafficLightPosition"]);
    #[cfg(target_os = "macos")]
    if let Some(native) = mac::native_window(window) {
        mac::configure(&native, msg);
    }
}

pub fn bounds(window: &Window) -> Value {
    #[cfg(target_os = "macos")]
    if let Some(native) = mac::native_window(window) {
        return mac::bounds(&native);
    }
    let bounds = window.bounds();
    json!({
        "x": f32::from(bounds.origin.x), "y": f32::from(bounds.origin.y),
        "width": f32::from(bounds.size.width), "height": f32::from(bounds.size.height),
    })
}

pub fn handle(window: &mut Window, _cx: &mut App, action: &str, value: &Value) -> bool {
    if action == "window-buttons" {
        position_buttons(window, value);
        return true;
    }
    #[cfg(target_os = "macos")]
    if let Some(native) = mac::native_window(window) {
        if action == "bounds" {
            // AppKit resizes synchronously while GPUI is already updating this window.
            // Its resize callback cannot re-enter GPUI to relayout the WebView.
            if mac::set_bounds(&native, value) {
                window.bounds_changed(_cx);
            }
            return true;
        }
        return mac::handle(&native, action, value);
    }
    false
}

#[cfg(test)]
mod tests {
    use super::has_drag_regions;
    use serde_json::json;

    #[test]
    fn drag_regions_require_the_app_preload_and_movable_main_window() {
        assert!(has_drag_regions(&json!({ "preload": "/app/preload.js" })));
        assert!(!has_drag_regions(&json!({
            "preload": "/app/preload.js",
            "child": true,
        })));
        assert!(!has_drag_regions(&json!({
            "preload": "/app/preload.js",
            "movable": false,
        })));
        assert!(!has_drag_regions(&json!({
            "preload": "/app/wordPanelPreload.js",
        })));
        assert!(!has_drag_regions(&json!({
            "preload": "/app/preload.js.map",
        })));
    }
}

#[cfg(target_os = "macos")]
mod mac {
    use super::*;
    use block2::RcBlock;
    use objc2::{
        MainThreadOnly, Message,
        rc::{Retained, Weak},
        runtime::AnyObject,
    };
    use objc2_app_kit::{
        NSApplication, NSColor, NSEvent, NSEventMask, NSEventType, NSFloatingWindowLevel,
        NSMainMenuWindowLevel, NSModalPanelWindowLevel, NSNormalWindowLevel, NSPanel,
        NSPopUpMenuWindowLevel, NSRequestUserAttentionType, NSScreen, NSScreenSaverWindowLevel,
        NSStatusWindowLevel, NSView, NSWindow, NSWindowCollectionBehavior as Behavior,
        NSWindowStyleMask,
    };
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    use std::{cell::Cell, ptr::NonNull, rc::Rc};

    pub(crate) struct LocalMonitor(Retained<AnyObject>);

    impl LocalMonitor {
        fn install(mask: NSEventMask, observe: impl Fn(&NSEvent) + 'static) -> Option<Self> {
            let block = RcBlock::new(move |event: NonNull<NSEvent>| -> *mut NSEvent {
                // SAFETY: AppKit supplies a live event on the main thread.
                observe(unsafe { event.as_ref() });
                event.as_ptr()
            });
            // SAFETY: the monitor returns the original event without consuming it.
            unsafe { NSEvent::addLocalMonitorForEventsMatchingMask_handler(mask, &block) }.map(Self)
        }
    }

    impl Drop for LocalMonitor {
        fn drop(&mut self) {
            // SAFETY: this token was returned by addLocalMonitor and is removed once.
            unsafe { NSEvent::removeMonitor(&self.0) };
        }
    }

    // WebKit skips pointer entry in non-key panels. Observe AppKit's tracking
    // events without taking focus or turning a drag across the panel into a visit.
    pub(crate) fn track_hover(
        window: &Window,
        report: impl Fn(bool) + 'static,
    ) -> Option<LocalMonitor> {
        let owner = Weak::from_retained(&native_window(window)?);
        let hovering = Cell::new(false);
        let mask = NSEventMask::MouseEntered | NSEventMask::MouseExited;
        LocalMonitor::install(mask, move |event| {
            let Some(window) = owner.load() else { return };
            if event.windowNumber() != window.windowNumber() {
                return;
            }
            let entered = event.r#type() == NSEventType::MouseEntered;
            if entered && (window.isKeyWindow() || NSEvent::pressedMouseButtons() != 0) {
                return;
            }
            if hovering.replace(entered) != entered {
                report(entered);
            }
        })
    }

    // WebKit receives the press directly. By the time its IPC arrives, AppKit's
    // currentEvent may have changed. Keep the original press for this view only.
    pub(super) struct DragMonitor {
        _monitor: LocalMonitor,
        window: Weak<NSWindow>,
        press: Rc<Cell<Option<Retained<NSEvent>>>>,
    }

    impl DragMonitor {
        pub(super) fn install(window: &Window) -> Option<Self> {
            let window = Weak::from_retained(&native_window(window)?);
            let press = Rc::new(Cell::new(None));
            let pending = press.clone();
            let owner = window.clone();
            let mask = NSEventMask::LeftMouseDown | NSEventMask::LeftMouseUp;
            let monitor = LocalMonitor::install(mask, move |mouse| {
                pending.set(None);
                if mouse.r#type() == NSEventType::LeftMouseDown
                    && let Some(window) = owner.load()
                    && mouse.windowNumber() == window.windowNumber()
                {
                    pending.set(Some(mouse.retain()));
                }
            })?;
            Some(Self {
                _monitor: monitor,
                window,
                press,
            })
        }

        pub(super) fn start(&self) {
            // AppKit can swallow mouseUp when the Window Server takes over.
            if let Some(event) = self.press.take()
                && NSEvent::pressedMouseButtons() & 1 != 0
                && let Some(window) = self.window.load()
                && window.isMovable()
                && !window.styleMask().contains(NSWindowStyleMask::FullScreen)
                && event.windowNumber() == window.windowNumber()
            {
                window.performWindowDragWithEvent(&event);
            }
        }
    }

    pub(super) fn native_window(window: &Window) -> Option<Retained<NSWindow>> {
        let RawWindowHandle::AppKit(handle) = HasWindowHandle::window_handle(window).ok()?.as_raw()
        else {
            return None;
        };
        // GPUI keeps this NSView alive during the UI-thread window update.
        let view = unsafe { &*handle.ns_view.as_ptr().cast::<NSView>() };
        view.window()
    }

    // The desktop API measures down from the primary display's top-left, even
    // for windows on a different display. AppKit measures up from its bottom-left.
    fn primary_top(window: &NSWindow) -> f64 {
        NSScreen::screens(window.mtm())
            .firstObject()
            .map_or(0., |screen| {
                let frame = screen.frame();
                frame.origin.y + frame.size.height
            })
    }

    pub(super) fn bounds(window: &NSWindow) -> Value {
        let frame = window.frame();
        json!({
            "x": frame.origin.x, "y": primary_top(window) - frame.origin.y - frame.size.height,
            "width": frame.size.width, "height": frame.size.height,
        })
    }

    /// Returns whether the content needs a new layout. Position-only drags skip it.
    pub(super) fn set_bounds(window: &NSWindow, value: &Value) -> bool {
        let previous = window.frame();
        let mut frame = previous;
        let top = primary_top(window);
        let y = value["y"]
            .as_f64()
            .unwrap_or(top - frame.origin.y - frame.size.height);
        let minimum = window.minSize();
        frame.size.width = value["width"]
            .as_f64()
            .unwrap_or(frame.size.width)
            .max(minimum.width);
        frame.size.height = value["height"]
            .as_f64()
            .unwrap_or(frame.size.height)
            .max(minimum.height);
        frame.origin.x = value["x"].as_f64().unwrap_or(frame.origin.x);
        frame.origin.y = top - y - frame.size.height;
        if frame != previous {
            window.setFrame_display(frame, true);
        }
        frame.size != previous.size
    }

    fn set_level(window: &NSWindow, enabled: bool, level: &Value) {
        let level = match (enabled, level.as_str()) {
            (false, _) | (_, Some("normal")) => NSNormalWindowLevel,
            (_, Some("modal-panel")) => NSModalPanelWindowLevel,
            (_, Some("main-menu")) => NSMainMenuWindowLevel,
            (_, Some("status")) => NSStatusWindowLevel,
            (_, Some("pop-up-menu")) => NSPopUpMenuWindowLevel,
            (_, Some("screen-saver")) => NSScreenSaverWindowLevel,
            _ => NSFloatingWindowLevel,
        };
        window.setLevel(level);
    }

    fn all_workspaces(window: &NSWindow, enabled: bool, fullscreen: bool) {
        let mut behavior = window.collectionBehavior();
        if enabled {
            behavior.remove(Behavior::MoveToActiveSpace);
            if fullscreen {
                behavior.remove(Behavior::FullScreenPrimary | Behavior::FullScreenNone);
            }
        }
        behavior.set(Behavior::CanJoinAllSpaces, enabled);
        behavior.set(Behavior::FullScreenAuxiliary, enabled && fullscreen);
        window.setCollectionBehavior(behavior);
    }

    fn set_focusable(window: &NSWindow, focusable: bool) {
        if let Some(panel) = window.downcast_ref::<NSPanel>() {
            panel.setBecomesKeyOnlyIfNeeded(!focusable);
        }
        if !focusable && window.isKeyWindow() {
            window.resignKeyWindow();
        }
    }

    fn set_background(window: &NSWindow, value: &Value) {
        let Some(hex) = value.as_str().and_then(|color| color.strip_prefix('#')) else {
            return;
        };
        let Ok(rgba) = u32::from_str_radix(hex, 16) else {
            return;
        };
        let rgba = match hex.len() {
            6 => rgba << 8 | 255,
            8 => rgba,
            _ => return,
        };
        let component = |shift: u32| f64::from((rgba >> shift) & 255) / 255.;
        let color = NSColor::colorWithSRGBRed_green_blue_alpha(
            component(24),
            component(16),
            component(8),
            component(0),
        );
        window.setBackgroundColor(Some(&color));
    }

    fn flash(window: &NSWindow, enabled: bool) {
        // Dock attention requests belong to the application, not to a window.
        thread_local! { static REQUEST: Cell<Option<isize>> = const { Cell::new(None) }; }
        let app = NSApplication::sharedApplication(window.mtm());
        REQUEST.with(|request| {
            if let Some(previous) = request.take() {
                app.cancelUserAttentionRequest(previous);
            }
            if enabled {
                request.set(Some(app.requestUserAttention(
                    NSRequestUserAttentionType::InformationalRequest,
                )));
            }
        });
    }

    pub(super) fn configure(window: &NSWindow, msg: &Value) {
        if msg["maximized"] != true {
            set_bounds(window, msg);
        }
        if let Some(value) = msg["hasShadow"].as_bool() {
            window.setHasShadow(value);
        }
        if let Some(value) = msg["movable"].as_bool() {
            window.setMovable(value);
        }
        if let Some(value) = msg["opacity"].as_f64() {
            window.setAlphaValue(value.clamp(0., 1.));
        }
        if window.downcast_ref::<NSPanel>().is_some() {
            window.setHidesOnDeactivate(false);
        }
        set_focusable(window, msg["focusable"] != false);
        set_background(window, &msg["backgroundColor"]);
        window.setIgnoresMouseEvents(msg["ignoreMouseEvents"] == true);
        set_level(window, msg["alwaysOnTop"] == true, &msg["alwaysOnTopLevel"]);
        if let Some(enabled) = msg["allWorkspaces"].as_bool() {
            all_workspaces(window, enabled, msg["visibleOnFullScreen"] == true);
        }
    }

    pub(super) fn handle(window: &NSWindow, action: &str, value: &Value) -> bool {
        match action {
            "minimum" => {
                let mut size = window.minSize();
                size.width = value["width"].as_f64().unwrap_or(size.width).max(1.);
                size.height = value["height"].as_f64().unwrap_or(size.height).max(1.);
                window.setMinSize(size);
            }
            "all-workspaces" => all_workspaces(
                window,
                value["enabled"] == true,
                value["visibleOnFullScreen"] == true,
            ),
            "always-on-top" => set_level(window, value["enabled"] == true, &value["level"]),
            "mouse" => window.setIgnoresMouseEvents(value["ignore"] == true),
            "opacity" => window.setAlphaValue(value.as_f64().unwrap_or(1.).clamp(0., 1.)),
            "focusable" => set_focusable(window, value == true),
            "flash" => flash(window, value == true),
            "background" => set_background(window, value),
            "show" | "raise" => window.orderFrontRegardless(),
            "hide" => window.orderOut(None),
            "restore" => window.deminiaturize(None),
            _ => return false,
        }
        true
    }
}
