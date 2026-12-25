use serde::{Deserialize, Serialize};
use std::os::windows::process::CommandExt;
use std::process::{Command, Stdio};
use std::path::PathBuf;
use std::thread;
use std::time::{Duration, Instant};
use tauri::Manager;

const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Deserialize, Serialize, Debug, Clone)]
pub struct OutlookMeeting {
    pub subject: Option<String>,
    pub start: Option<String>,
    pub end: Option<String>,
    pub location: Option<String>,
    pub entry_id: Option<String>,
}

fn load_outlook_meetings(date: String, helper_path: PathBuf) -> Result<Vec<OutlookMeeting>, String> {
    let mut child = Command::new(&helper_path)
        .arg(&date)
        .creation_flags(CREATE_NO_WINDOW)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to start the bundled Outlook helper at {}: {}", helper_path.display(), e))?;

    let deadline = Instant::now() + Duration::from_secs(8);
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) if Instant::now() < deadline => thread::sleep(Duration::from_millis(50)),
            Ok(None) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(
                    "Outlook took too long to respond. Try refreshing the Meetings section."
                        .to_string(),
                );
            }
            Err(error) => return Err(format!("Could not wait for Outlook helper: {error}")),
        }
    }

    let output = child
        .wait_with_output()
        .map_err(|e| format!("Could not read Outlook helper output: {e}"))?;

    if output.status.success() {
        let json = String::from_utf8_lossy(&output.stdout).to_string();
        let meetings: Vec<OutlookMeeting> =
            serde_json::from_str(&json).map_err(|e| format!("Failed to parse JSON: {}", e))?;
        Ok(meetings)
    } else {
        let details = String::from_utf8_lossy(&output.stderr).trim().to_string();
        Err(if details.is_empty() {
            "Could not read Outlook. Make sure classic Outlook desktop is installed, signed in, and matches this app's 64-bit architecture.".to_string()
        } else {
            format!("Could not read Outlook: {details}")
        })
    }
}

#[tauri::command]
pub async fn get_outlook_meetings(app: tauri::AppHandle, date: String) -> Result<Vec<OutlookMeeting>, String> {
    let installed_helper = app
        .path()
        .resource_dir()
        .map_err(|error| format!("Could not locate application resources: {error}"))?
        .join("outlook")
        .join("OutlookInterop.exe");
    let development_helper = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("resources")
        .join("outlook")
        .join("OutlookInterop.exe");
    let helper_path = if installed_helper.exists() { installed_helper } else { development_helper };

    tauri::async_runtime::spawn_blocking(move || load_outlook_meetings(date, helper_path))
        .await
        .map_err(|error| format!("Outlook worker failed: {error}"))?
}
