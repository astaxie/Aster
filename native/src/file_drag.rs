//! Observe macOS file drags without running a separate pasteboard helper.
use std::{
    cell::{Cell, RefCell},
    ptr::NonNull,
};

use anyhow::{Context, Result};
use block2::RcBlock;
use objc2::{rc::Retained, runtime::AnyObject};
use objc2_app_kit::{
    NSEvent, NSEventMask, NSEventType, NSPasteboard, NSPasteboardNameDrag, NSPasteboardTypeFileURL,
};
use objc2_foundation::{NSArray, NSRunLoop, NSRunLoopCommonModes, NSString, NSTimer, NSURL};
use serde_json::{Value, json};

const MAX_FILES: usize = 20;

fn file_paths(board: &NSPasteboard) -> Vec<String> {
    // Check explicit URLs first. AppKit can synthesize a legacy filename even
    // for a non-file URL mislabeled as a file by the drag source.
    if let Some(items) = board.pasteboardItems() {
        let mut has_urls = false;
        let mut files = Vec::new();
        for index in 0..items.count().min(MAX_FILES) {
            let item = items.objectAtIndex(index);
            // SAFETY: AppKit exports a process-lifetime file URL type constant.
            let Some(text) = item.stringForType(unsafe { NSPasteboardTypeFileURL }) else {
                continue;
            };
            has_urls = true;
            if let Some(url) = NSURL::URLWithString(&text)
                && url.isFileURL()
                && let Some(path) = url.path()
            {
                files.push(path.to_string());
            }
        }
        if has_urls {
            files.retain(|name| name.starts_with('/'));
            return files;
        }
    }
    if let Some(list) = board.propertyListForType(&NSString::from_str("NSFilenamesPboardType"))
        && let Some(names) = list.downcast_ref::<NSArray>()
    {
        return (0..names.count().min(MAX_FILES))
            .map(|index| names.objectAtIndex(index))
            .filter_map(|item| item.downcast_ref::<NSString>().map(|name| name.to_string()))
            .filter(|name| name.starts_with('/'))
            .collect();
    }
    Vec::new()
}

thread_local! {
    static MONITOR: RefCell<Option<Monitor>> = const { RefCell::new(None) };
}

struct EventToken(Retained<AnyObject>);

impl Drop for EventToken {
    fn drop(&mut self) {
        // SAFETY: Each token was returned by AppKit and is removed exactly once.
        unsafe { NSEvent::removeMonitor(&self.0) };
    }
}

struct Monitor {
    _global: EventToken,
    _local: EventToken,
    board: Retained<NSPasteboard>,
    change: Cell<isize>,
    dragging: Cell<bool>,
    timer: Cell<Option<Retained<NSTimer>>>,
    send: Box<dyn Fn(&str, Vec<String>)>,
}

impl Monitor {
    fn release(&self) {
        if let Some(timer) = self.timer.take() {
            timer.invalidate();
        }
        if self.dragging.replace(false) {
            (self.send)("drag-end", Vec::new());
        }
    }

    fn press(&self) {
        self.change.set(self.board.changeCount());
        let tick = RcBlock::new(|_: NonNull<NSTimer>| {
            MONITOR.with_borrow(|current| {
                if let Some(monitor) = current {
                    monitor.check_drag();
                }
            });
        });
        // SAFETY: the block captures nothing. Common modes keep it active during
        // tracking loops, which can consume the mouse-up event before the monitor.
        unsafe {
            let timer = NSTimer::timerWithTimeInterval_repeats_block(0.08, true, &tick);
            NSRunLoop::mainRunLoop().addTimer_forMode(&timer, NSRunLoopCommonModes);
            self.timer.set(Some(timer));
        }
    }

    fn check_drag(&self) {
        if NSEvent::pressedMouseButtons() & 1 == 0 {
            self.release();
            return;
        }
        if self.dragging.get() {
            return;
        }
        let count = self.board.changeCount();
        if self.change.replace(count) == count {
            return;
        }
        let paths = file_paths(&self.board);
        if !paths.is_empty() {
            self.dragging.set(true);
            (self.send)("drag-start", paths);
        }
    }
}

impl Drop for Monitor {
    fn drop(&mut self) {
        if let Some(timer) = self.timer.take() {
            timer.invalidate();
        }
    }
}

fn handle_mouse(event: NonNull<NSEvent>) {
    MONITOR.with_borrow(|current| {
        let Some(monitor) = current else {
            return;
        };
        monitor.release();
        // SAFETY: AppKit supplies a live event for the duration of the callback.
        if unsafe { event.as_ref() }.r#type() == NSEventType::LeftMouseDown {
            monitor.press();
        }
    });
}

pub fn observe(msg: &Value, respond: impl Fn(Value) + 'static) -> Result<Value> {
    MONITOR.take();
    if msg["enabled"] != true {
        return Ok(Value::Null);
    }
    let generation = msg["generation"]
        .as_u64()
        .context("Missing drag generation")?;
    let mask = NSEventMask::LeftMouseDown | NSEventMask::LeftMouseUp;
    let global =
        NSEvent::addGlobalMonitorForEventsMatchingMask_handler(mask, &RcBlock::new(handle_mouse))
            .context("Unable to observe external drags")?;
    let global = EventToken(global);
    let local = RcBlock::new(|event: NonNull<NSEvent>| {
        handle_mouse(event);
        event.as_ptr()
    });
    // SAFETY: the local block returns the incoming event unmodified.
    let local = unsafe { NSEvent::addLocalMonitorForEventsMatchingMask_handler(mask, &local) }
        .context("Unable to observe local drags")?;
    MONITOR.set(Some(Monitor {
        _global: global,
        _local: EventToken(local),
        // SAFETY: the drag pasteboard name is a process-lifetime AppKit constant.
        board: NSPasteboard::pasteboardWithName(unsafe { NSPasteboardNameDrag }),
        change: Cell::new(0),
        dragging: Cell::new(false),
        timer: Cell::new(None),
        send: Box::new(move |event, paths| {
            respond(json!({
                "type": "file-drag", "generation": generation, "event": event, "paths": paths
            }))
        }),
    }));
    Ok(Value::Null)
}
