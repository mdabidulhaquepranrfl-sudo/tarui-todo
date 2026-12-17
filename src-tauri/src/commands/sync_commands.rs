use tauri::State;

use crate::db::AppDatabase;
use crate::services::drive_sync::{self, SyncStatusDto};
use crate::services::google_auth::{self, AuthStatusDto};

#[tauri::command]
pub fn get_auth_status() -> Result<AuthStatusDto, String> {
    google_auth::get_auth_status()
}

#[tauri::command]
pub fn save_oauth_client_config(
    client_id: String,
    client_secret: Option<String>,
) -> Result<AuthStatusDto, String> {
    google_auth::save_client_config(&client_id, client_secret)
}

#[tauri::command]
pub async fn sign_in_with_google() -> Result<AuthStatusDto, String> {
    google_auth::sign_in_with_google().await
}

#[tauri::command]
pub async fn sign_out_google() -> Result<AuthStatusDto, String> {
    google_auth::sign_out().await
}

#[tauri::command]
pub fn get_sync_status(db: State<'_, AppDatabase>) -> Result<SyncStatusDto, String> {
    drive_sync::get_sync_status(&db)
}

#[tauri::command]
pub async fn sync_now(db: State<'_, AppDatabase>) -> Result<SyncStatusDto, String> {
    drive_sync::sync_now(&db).await
}
