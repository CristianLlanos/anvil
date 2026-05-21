use serde::Deserialize;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::OnceLock;
use tauri::Manager;

#[derive(Debug, Deserialize)]
struct ThemeFile {
    #[allow(dead_code)]
    name: Option<String>,
    colors: Option<HashMap<String, String>>,
}

static RESOURCE_DIR: OnceLock<PathBuf> = OnceLock::new();

pub fn init(app_handle: &tauri::AppHandle) {
    if let Ok(path) = app_handle.path().resource_dir() {
        RESOURCE_DIR.set(path).ok();
    }
}

fn user_themes_dir() -> PathBuf {
    let dir = dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("anvil")
        .join("themes");
    fs::create_dir_all(&dir).ok();
    dir
}

fn find_theme_file(name: &str) -> Option<PathBuf> {
    let user_path = user_themes_dir().join(format!("{}.toml", name));
    if user_path.exists() {
        return Some(user_path);
    }
    if let Some(resource_dir) = RESOURCE_DIR.get() {
        let bundled_path = resource_dir.join("themes").join(format!("{}.toml", name));
        if bundled_path.exists() {
            return Some(bundled_path);
        }
    }
    None
}

pub fn get_theme(name: &str) -> Result<HashMap<String, serde_json::Value>, String> {
    let path = find_theme_file(name).ok_or_else(|| format!("Theme '{}' not found", name))?;
    let content = fs::read_to_string(&path).map_err(|e| format!("Failed to read theme: {}", e))?;
    let theme: ThemeFile =
        toml::from_str(&content).map_err(|e| format!("Failed to parse theme: {}", e))?;

    let mut result = HashMap::new();
    if let Some(colors) = theme.colors {
        for (key, value) in colors {
            result.insert(key, serde_json::Value::String(value));
        }
    }
    Ok(result)
}

pub fn list_themes() -> Vec<String> {
    let mut themes = Vec::new();

    if let Some(resource_dir) = RESOURCE_DIR.get() {
        let bundled_dir = resource_dir.join("themes");
        if let Ok(entries) = fs::read_dir(bundled_dir) {
            for entry in entries.flatten() {
                if let Some(name) = entry.path().file_stem() {
                    themes.push(name.to_string_lossy().to_string());
                }
            }
        }
    }

    if let Ok(entries) = fs::read_dir(user_themes_dir()) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().is_some_and(|e| e == "toml") {
                if let Some(name) = path.file_stem() {
                    let name = name.to_string_lossy().to_string();
                    if !themes.contains(&name) {
                        themes.push(name);
                    }
                }
            }
        }
    }

    themes
}
