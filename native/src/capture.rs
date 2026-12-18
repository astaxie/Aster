use crate::host::Host;
use anyhow::Result;
use serde_json::Value;

#[cfg(target_os = "macos")]
fn png(image: &objc2_app_kit::NSImage) -> Result<String> {
    use anyhow::Context;
    use base64::{Engine, engine::general_purpose::STANDARD};
    use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep};
    use objc2_foundation::NSDictionary;

    let bitmap = image
        .TIFFRepresentation()
        .and_then(|data| NSBitmapImageRep::imageRepWithData(&data))
        .context("WebKit returned an empty snapshot")?;
    // SAFETY: the empty dictionary requests the default PNG encoding options.
    let bytes = unsafe {
        bitmap.representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::new())
    }
    .context("Could not encode the WebKit snapshot as PNG")?;
    Ok(STANDARD.encode(bytes.to_vec()))
}

#[cfg(target_os = "macos")]
pub fn capture(web: &wry::WebView, msg: &Value, host: Host) -> Result<()> {
    use anyhow::{Context, ensure};
    use block2::RcBlock;
    use objc2::MainThreadOnly;
    use objc2_app_kit::NSImage;
    use objc2_foundation::{NSError, NSNumber};
    use objc2_web_kit::WKSnapshotConfiguration;
    use serde_json::json;
    use wry::WebViewExtMacOS;

    let view = web.webview();
    let mut rect = view.bounds();
    if let Some(region) = msg["rect"].as_object() {
        let number = |key| {
            region
                .get(key)
                .and_then(Value::as_f64)
                .context("Invalid capture region")
        };
        rect.origin.x = number("x")?;
        rect.origin.y = number("y")?;
        rect.size.width = number("width")?;
        rect.size.height = number("height")?;
    }
    ensure!(
        rect.size.width > 0. && rect.size.height > 0.,
        "Empty WebView capture region"
    );
    let scale = web.ns_window().backingScaleFactor();
    let pixels = msg["outputWidth"]
        .as_f64()
        .unwrap_or(rect.size.width * scale);
    ensure!(
        pixels > 0. && pixels * pixels * rect.size.height / rect.size.width <= 80_000_000.,
        "Invalid snapshot dimensions"
    );
    // WKSnapshotConfiguration accepts points. Keep high-DPI exports at the
    // requested pixel dimensions before allocating the intermediate bitmap.
    let config = unsafe {
        let config = WKSnapshotConfiguration::new(view.mtm());
        config.setRect(rect);
        config.setSnapshotWidth(Some(&NSNumber::new_f64(pixels / scale)));
        config.setAfterScreenUpdates(true);
        config
    };
    let request = msg["request"].clone();
    let completion = RcBlock::new(move |image: *mut NSImage, error: *mut NSError| {
        // WebKit lends these nullable objects for the duration of the callback.
        let result = if let Some(error) = unsafe { error.as_ref() } {
            Err(anyhow::anyhow!("{}", error.localizedDescription()))
        } else {
            unsafe { image.as_ref() }
                .context("WebKit did not return a snapshot")
                .and_then(png)
        };
        host.send(match result {
            Ok(value) => json!({"type":"result", "request":request, "value":value}),
            Err(error) => json!({"type":"result", "request":request, "error":error.to_string()}),
        });
    });
    // WebKit copies the block for its asynchronous completion on the main thread.
    unsafe { view.takeSnapshotWithConfiguration_completionHandler(Some(&config), &completion) };
    Ok(())
}

#[cfg(not(target_os = "macos"))]
pub fn capture(_: &wry::WebView, _: &Value, _: Host) -> Result<()> {
    anyhow::bail!("WebView capture is unavailable on this platform")
}
