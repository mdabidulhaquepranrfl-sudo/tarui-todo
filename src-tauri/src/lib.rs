mod commands;
mod db;
mod services;

use tauri::Manager;

use crate::commands::sync_commands::{
    get_auth_status, get_sync_status, save_oauth_client_config, sign_in_with_google,
    sign_out_google, sync_now,
};
use crate::commands::task_commands::{
    add_manual_time_entry, create_milestone, create_project, create_status, create_subtask,
    create_task, delete_milestone, delete_project, delete_status, delete_subtask, delete_task,
    get_task_history, get_task_subtasks, load_initial_data, move_task_to_status,
    rename_milestone, rename_project, rename_status, rename_subtask, reorder_status,
    restore_task, set_default_status, toggle_complete_task, toggle_subtask,
    update_status_color, update_task,
};
use crate::db::AppDatabase;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
            let db_path = app_data_dir.join("todo.db");
            let database = AppDatabase::open_at(&db_path)?;
            app.manage(database);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_initial_data,
            create_task,
            update_task,
            move_task_to_status,
            toggle_complete_task,
            restore_task,
            get_task_history,
            add_manual_time_entry,
            delete_task,
            create_status,
            rename_status,
            update_status_color,
            set_default_status,
            reorder_status,
            delete_status,
            create_project,
            rename_project,
            delete_project,
            create_milestone,
            rename_milestone,
            delete_milestone,
            get_task_subtasks,
            create_subtask,
            toggle_subtask,
            rename_subtask,
            delete_subtask,
            get_auth_status,
            save_oauth_client_config,
            sign_in_with_google,
            sign_out_google,
            get_sync_status,
            sync_now,
        ])
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
