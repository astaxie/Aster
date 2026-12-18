use crate::host::Host;
use base64::{Engine, engine::general_purpose::STANDARD};
use percent_encoding::percent_decode_str;
use serde_json::{Value, json};
use std::{
    borrow::Cow,
    collections::HashMap,
    fs,
    path::Path,
    sync::{Arc, Mutex},
};
use wry::{RequestAsyncResponder, WebViewBuilder, http::Response};

#[derive(Default, Clone)]
pub struct Protocols {
    pub schemes: Vec<String>,
    pending: Arc<Mutex<HashMap<String, RequestAsyncResponder>>>,
}

impl Protocols {
    pub fn register(
        &self,
        mut builder: WebViewBuilder<'static>,
        host: Host,
        csp: Option<String>,
        ui_scheme: &str,
    ) -> WebViewBuilder<'static> {
        let dist = host.root.join("dist");
        builder = builder.with_custom_protocol(ui_scheme.into(), move |_, req| {
            let path = req.uri().path();
            let Some(file) = asset(&dist, path) else {
                return Response::builder()
                    .status(404)
                    .body(Cow::Owned(vec![]))
                    .unwrap();
            };
            let mut response = Response::builder().header(
                "Content-Type",
                mime_guess::from_path(&file)
                    .first_or_octet_stream()
                    .as_ref(),
            );
            if let Some(policy) = &csp {
                response = response.header("Content-Security-Policy", policy);
            }
            match fs::read(file) {
                Ok(bytes) => response.body(Cow::Owned(bytes)).unwrap(),
                Err(_) => Response::builder()
                    .status(404)
                    .body(Cow::Owned(vec![]))
                    .unwrap(),
            }
        });
        for scheme in self.schemes.clone() {
            let host = host.clone();
            let pending = self.pending.clone();
            builder = builder.with_asynchronous_custom_protocol(scheme.clone(), move |_, req, responder| {
                let request = uuid::Uuid::new_v4().to_string();
                let headers: HashMap<_, _> = req.headers().iter().map(|(k, v)| (k.as_str(), v.to_str().unwrap_or_default())).collect();
                pending.lock().unwrap().insert(request.clone(), responder);
                host.send(json!({"type":"protocol", "scheme":scheme, "request":request, "url":req.uri().to_string(), "method":req.method().as_str(), "headers":headers}));
            });
        }
        builder
    }

    pub fn reply(&self, msg: &Value) {
        let key = msg["request"].as_str().unwrap_or_default();
        let Some(responder) = self.pending.lock().unwrap().remove(key) else {
            return;
        };
        let mut response = Response::builder().status(msg["status"].as_u64().unwrap_or(500) as u16);
        if let Some(headers) = msg["headers"].as_object() {
            for (name, value) in headers {
                if let Some(value) = value.as_str() {
                    response = response.header(name, value);
                }
            }
        }
        let bytes = STANDARD
            .decode(msg["body"].as_str().unwrap_or_default())
            .unwrap_or_default();
        responder.respond(
            response
                .body(bytes)
                .unwrap_or_else(|_| Response::builder().status(500).body(vec![]).unwrap()),
        );
    }
}

fn asset(root: &Path, path: &str) -> Option<std::path::PathBuf> {
    let relative = percent_decode_str(path.trim_start_matches('/'))
        .decode_utf8()
        .ok()?;
    let root = root.canonicalize().ok()?;
    let file = root.join(relative.as_ref()).canonicalize().ok()?;
    (file.starts_with(root) && file.is_file()).then_some(file)
}
