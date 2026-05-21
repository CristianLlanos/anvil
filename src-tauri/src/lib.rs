mod commands;
mod environment;
mod http_client;
pub mod theme;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            theme::init(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::execute_request,
            commands::get_theme,
            commands::list_themes,
            commands::set_theme,
            commands::load_environments,
            commands::save_environments,
            commands::load_collections,
            commands::save_collection,
            commands::export_environments,
            commands::import_environments,
            commands::load_filters,
            commands::save_filters,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
