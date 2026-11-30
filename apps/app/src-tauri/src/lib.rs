use tauri::Manager;

mod db;
mod files;
mod secrets;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            app.manage(db::Databases::new(app.path().app_data_dir()?.join("databases")));
            app.manage(files::Files::new(app.path().app_data_dir()?.join("files"), app.path().app_cache_dir()?));
            app.manage(secrets::Secrets::new(secrets::platform_store()?, &app.config().identifier));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            db::db_batch,
            db::db_select,
            db::db_delete_all,
            files::file_has,
            files::file_read,
            files::file_write,
            files::file_open_copy,
            files::shared_file_read,
            files::shared_files_clear,
            files::files_delete_all,
            secrets::session_token_get,
            secrets::session_token_set,
            secrets::session_token_delete
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
