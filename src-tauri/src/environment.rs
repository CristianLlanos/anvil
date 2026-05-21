use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnvVariable {
    pub value: String,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub secret: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Environment {
    pub name: String,
    pub variables: HashMap<String, EnvVariable>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnvironmentFile {
    pub environments: Vec<Environment>,
    pub active: Option<String>,
}

fn env_file_path() -> PathBuf {
    let config_dir = dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("anvil");
    fs::create_dir_all(&config_dir).ok();
    config_dir.join("environments.json")
}

fn migrate_variable(val: &serde_json::Value) -> EnvVariable {
    match val {
        serde_json::Value::String(s) => EnvVariable {
            value: s.clone(),
            secret: false,
        },
        serde_json::Value::Object(_) => serde_json::from_value(val.clone()).unwrap_or(EnvVariable {
            value: String::new(),
            secret: false,
        }),
        _ => EnvVariable {
            value: val.to_string(),
            secret: false,
        },
    }
}

pub fn migrate_from_value(raw: &serde_json::Value) -> Option<EnvironmentFile> {
    migrate_environments(raw)
}

fn migrate_environments(raw: &serde_json::Value) -> Option<EnvironmentFile> {
    let obj = raw.as_object()?;
    let envs_raw = obj.get("environments")?.as_array()?;
    let active = obj.get("active").and_then(|a| a.as_str()).map(String::from);

    let mut environments = Vec::new();
    for env_raw in envs_raw {
        let env_obj = env_raw.as_object()?;
        let name = env_obj.get("name")?.as_str()?.to_string();
        let vars_raw = env_obj.get("variables")?.as_object()?;

        let mut variables = HashMap::new();
        for (key, val) in vars_raw {
            variables.insert(key.clone(), migrate_variable(val));
        }

        environments.push(Environment { name, variables });
    }

    Some(EnvironmentFile {
        environments,
        active,
    })
}

fn default_env_file() -> EnvironmentFile {
    EnvironmentFile {
        environments: vec![Environment {
            name: "default".to_string(),
            variables: HashMap::new(),
        }],
        active: Some("default".to_string()),
    }
}

pub fn load() -> EnvironmentFile {
    let path = env_file_path();
    if path.exists() {
        let content = fs::read_to_string(&path).unwrap_or_default();
        // Try direct deserialization first (new format)
        if let Ok(env_file) = serde_json::from_str::<EnvironmentFile>(&content) {
            return env_file;
        }
        // Fall back to migration from legacy format
        if let Ok(raw) = serde_json::from_str::<serde_json::Value>(&content) {
            if let Some(migrated) = migrate_environments(&raw) {
                // Save migrated format back to disk
                save(&migrated).ok();
                return migrated;
            }
        }
        default_env_file()
    } else {
        default_env_file()
    }
}

pub fn save(env_file: &EnvironmentFile) -> Result<(), String> {
    let path = env_file_path();
    let content =
        serde_json::to_string_pretty(env_file).map_err(|e| format!("Serialize error: {}", e))?;
    fs::write(&path, content).map_err(|e| format!("Write error: {}", e))?;
    Ok(())
}
