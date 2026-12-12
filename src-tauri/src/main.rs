#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;
use rusqlite::{Connection, DatabaseName};
use serde_json::Value;
use std::{fs, sync::Mutex};
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

type Practice = Mutex<Connection>;

#[tauri::command]
async fn practice(
    db: State<'_, Practice>,
    path: String,
    payload: Option<Value>,
) -> Result<Value, String> {
    let mut conn = db.lock().map_err(|_| "Database unavailable")?;
    db::request(&mut conn, &path, payload).map_err(|e| e.to_string())
}

#[tauri::command]
async fn export_database(app: tauri::AppHandle, db: State<'_, Practice>) -> Result<(), String> {
    let Some(file) = app
        .dialog()
        .file()
        .set_file_name("practice.sqlite")
        .add_filter("SQLite database", &["sqlite"])
        .blocking_save_file()
    else {
        return Ok(());
    };
    let path = file.into_path().map_err(|e| e.to_string())?;
    let conn = db.lock().map_err(|_| "Database unavailable")?;
    conn.backup(DatabaseName::Main, path, None)
        .map_err(|e| e.to_string())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            fs::create_dir_all(&dir)?;
            let conn = Connection::open(dir.join("practice.sqlite"))?;
            db::init(&conn)?;
            app.manage(Mutex::new(conn));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![practice, export_database])
        .run(tauri::generate_context!())
        .expect("Failed to launch SlopJack");
}
