use anyhow::{Context, Result};
use async_channel::Receiver;
use serde_json::Value;
use std::{
    env,
    io::{BufRead, BufReader, Write},
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::{Arc, mpsc},
    thread,
};

#[derive(Clone)]
pub struct Host {
    pub root: Arc<PathBuf>,
    pub dev_url: Option<String>,
    output: mpsc::Sender<Value>,
}

impl Host {
    pub fn launch() -> Result<(Self, Receiver<Value>, Child)> {
        let exe = env::current_exe()?;
        let parent = exe.parent().context("No application directory")?;
        #[cfg(target_os = "macos")]
        let resources = parent.join("../Resources");
        #[cfg(not(target_os = "macos"))]
        let resources = parent.join("resources");
        let packaged = resources.join("resources/desktop-entry.cjs").is_file();
        let root = if packaged {
            resources.canonicalize()?
        } else {
            PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .parent()
                .unwrap()
                .to_owned()
        };
        let node = if packaged {
            root.join(if cfg!(windows) { "node.exe" } else { "node" })
        } else {
            PathBuf::from(
                env::var_os("ASTER_NODE")
                    .unwrap_or_else(|| "node".into()),
            )
        };
        let mut cmd = Command::new(node);
        cmd.arg(root.join("resources/desktop-entry.cjs"))
            .args(env::args_os().skip(1))
            .current_dir(&root)
            .env("ASTER_EXECUTABLE", exe)
            .env("ASTER_ROOT", &root)
            .env("ASTER_PACKAGED", if packaged { "1" } else { "0" })
            .stdin(Stdio::piped())
            .stdout(Stdio::piped());
        if packaged {
            cmd.env_remove("GPUI_START_URL")
                .env_remove("NODE_OPTIONS")
                .env_remove("NODE_PATH")
                .env("NODE_ENV", "production");
        }
        let mut child = cmd
            .spawn()
            .context("Cannot launch the Node desktop service")?;
        let mut stdin = child.stdin.take().unwrap();
        let stdout = child.stdout.take().unwrap();
        let (writer, messages) = mpsc::channel::<Value>();
        thread::spawn(move || {
            for message in messages {
                // Serialize directly into the pipe. Formatting the JSON into a
                // temporary String first adds an allocation for every IPC
                // message, which is especially visible while a response is
                // streaming.
                if serde_json::to_writer(&mut stdin, &message).is_err()
                    || stdin.write_all(b"\n").is_err()
                {
                    break;
                }
            }
        });
        let (sender, receiver) = async_channel::bounded(256);
        thread::spawn(move || {
            let mut reader = BufReader::new(stdout);
            let mut line = String::new();
            loop {
                line.clear();
                let read = match reader.read_line(&mut line) {
                    Ok(read) => read,
                    Err(_) => break,
                };
                if read == 0 {
                    break;
                }
                match serde_json::from_str::<Value>(&line) {
                    Ok(message) if message["type"].is_string() => {
                        if sender.send_blocking(message).is_err() {
                            break;
                        }
                    }
                    _ => eprintln!("[Node] {line}"),
                }
            }
        });
        let dev_url = if packaged {
            None
        } else {
            env::var("GPUI_START_URL").ok()
        };
        Ok((
            Self {
                root: Arc::new(root),
                output: writer,
                dev_url,
            },
            receiver,
            child,
        ))
    }

    pub fn send(&self, message: Value) {
        if self.output.send(message).is_err() {
            eprintln!("[GPUI] Desktop service disconnected");
        }
    }
}
