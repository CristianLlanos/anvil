use crate::environment::{self, EnvironmentFile};
use crate::http_client::{self, HttpRequest, HttpResponse};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Collection {
    pub id: String,
    pub name: String,
    pub content: String,
}

fn collections_dir() -> PathBuf {
    let dir = dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("anvil")
        .join("collections");
    fs::create_dir_all(&dir).ok();
    dir
}

#[tauri::command]
pub async fn execute_request(request: HttpRequest) -> Result<HttpResponse, String> {
    http_client::execute(&request).await
}

#[tauri::command]
pub fn get_theme(name: String) -> Result<HashMap<String, serde_json::Value>, String> {
    crate::theme::get_theme(&name)
}

#[tauri::command]
pub fn list_themes() -> Vec<String> {
    crate::theme::list_themes()
}

#[tauri::command]
pub fn set_theme(_name: String) -> Result<(), String> {
    // TODO: persist theme preference
    Ok(())
}

#[tauri::command]
pub fn load_environments() -> EnvironmentFile {
    environment::load()
}

#[tauri::command]
pub fn save_environments(env_file: EnvironmentFile) -> Result<(), String> {
    environment::save(&env_file)
}

#[tauri::command]
pub fn load_collections() -> Vec<Collection> {
    let dir = collections_dir();
    let mut collections = Vec::new();
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().is_some_and(|e| e == "http") {
                if let Ok(content) = fs::read_to_string(&path) {
                    let name = path
                        .file_stem()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_string();
                    collections.push(Collection {
                        id: name.clone(),
                        name,
                        content,
                    });
                }
            }
        }
    }
    collections
}

#[tauri::command]
pub fn save_collection(collection: Collection) -> Result<(), String> {
    let dir = collections_dir();
    let path = dir.join(format!("{}.http", collection.id));
    fs::write(&path, &collection.content).map_err(|e| format!("Write error: {}", e))?;
    Ok(())
}

#[tauri::command]
pub fn export_environments(path: String, data: String) -> Result<(), String> {
    fs::write(&path, &data).map_err(|e| format!("Write error: {}", e))?;
    Ok(())
}

#[tauri::command]
pub fn import_environments(path: String) -> Result<EnvironmentFile, String> {
    let content = fs::read_to_string(&path).map_err(|e| format!("Read error: {}", e))?;
    let raw: serde_json::Value =
        serde_json::from_str(&content).map_err(|e| format!("Parse error: {}", e))?;
    environment::migrate_from_value(&raw).ok_or_else(|| "Invalid environment file format".to_string())
}

fn filters_path() -> PathBuf {
    let dir = dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("anvil");
    fs::create_dir_all(&dir).ok();
    dir.join("filters.json")
}

#[tauri::command]
pub fn load_filters() -> HashMap<String, String> {
    let path = filters_path();
    if path.exists() {
        fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default()
    } else {
        HashMap::new()
    }
}

#[tauri::command]
pub fn save_filters(filters: HashMap<String, String>) -> Result<(), String> {
    let path = filters_path();
    let content =
        serde_json::to_string_pretty(&filters).map_err(|e| format!("Serialize error: {}", e))?;
    fs::write(&path, content).map_err(|e| format!("Write error: {}", e))?;
    Ok(())
}
