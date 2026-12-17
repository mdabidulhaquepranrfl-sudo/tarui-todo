use tauri::State;

use crate::db::AppDatabase;
use crate::services::task_service::{
    self, CreateTaskInput, InitialDataDto, MilestoneDto, ProjectDto, StatusDto, SubtaskDto,
    TaskDto, TaskHistoryDto, UpdateTaskInput,
};

#[tauri::command]
pub fn load_initial_data(db: State<'_, AppDatabase>) -> Result<InitialDataDto, String> {
    task_service::load_initial_data(&db)
}

#[tauri::command]
pub fn create_task(db: State<'_, AppDatabase>, input: CreateTaskInput) -> Result<TaskDto, String> {
    task_service::create_task(&db, input)
}

#[tauri::command]
pub fn update_task(
    db: State<'_, AppDatabase>,
    task_id: String,
    input: UpdateTaskInput,
) -> Result<TaskDto, String> {
    task_service::update_task(&db, &task_id, input)
}

#[tauri::command]
pub fn move_task_to_status(
    db: State<'_, AppDatabase>,
    task_id: String,
    next_status_id: String,
    time_spent_minutes: Option<i64>,
) -> Result<TaskDto, String> {
    task_service::move_task_to_status(&db, &task_id, &next_status_id, time_spent_minutes)
}

#[tauri::command]
pub fn toggle_complete_task(
    db: State<'_, AppDatabase>,
    task_id: String,
) -> Result<TaskDto, String> {
    task_service::toggle_complete_task(&db, &task_id)
}

#[tauri::command]
pub fn restore_task(
    db: State<'_, AppDatabase>,
    task_id: String,
    target_status_id: Option<String>,
) -> Result<TaskDto, String> {
    task_service::restore_task(&db, &task_id, target_status_id)
}

#[tauri::command]
pub fn get_task_history(
    db: State<'_, AppDatabase>,
    task_id: String,
) -> Result<TaskHistoryDto, String> {
    task_service::get_task_history(&db, &task_id)
}

#[tauri::command]
pub fn add_manual_time_entry(
    db: State<'_, AppDatabase>,
    task_id: String,
    status_id: String,
    minutes: i64,
    spent_date: Option<String>,
) -> Result<TaskHistoryDto, String> {
    task_service::add_manual_time_entry(&db, &task_id, &status_id, minutes, spent_date)
}

#[tauri::command]
pub fn delete_task(db: State<'_, AppDatabase>, task_id: String) -> Result<(), String> {
    task_service::delete_task(&db, &task_id)
}

#[tauri::command]
pub fn create_status(
    db: State<'_, AppDatabase>,
    name: String,
    color: String,
) -> Result<Vec<StatusDto>, String> {
    task_service::create_status(&db, &name, &color)
}

#[tauri::command]
pub fn rename_status(
    db: State<'_, AppDatabase>,
    status_id: String,
    name: String,
) -> Result<Vec<StatusDto>, String> {
    task_service::rename_status(&db, &status_id, &name)
}

#[tauri::command]
pub fn update_status_color(
    db: State<'_, AppDatabase>,
    status_id: String,
    color: String,
) -> Result<Vec<StatusDto>, String> {
    task_service::update_status_color(&db, &status_id, &color)
}

#[tauri::command]
pub fn set_default_status(
    db: State<'_, AppDatabase>,
    status_id: String,
) -> Result<Vec<StatusDto>, String> {
    task_service::set_default_status(&db, &status_id)
}

#[tauri::command]
pub fn reorder_status(
    db: State<'_, AppDatabase>,
    status_id: String,
    direction: String,
) -> Result<Vec<StatusDto>, String> {
    task_service::reorder_status(&db, &status_id, &direction)
}

#[tauri::command]
pub fn delete_status(
    db: State<'_, AppDatabase>,
    status_id: String,
) -> Result<InitialDataDto, String> {
    task_service::delete_status(&db, &status_id)
}

#[tauri::command]
pub fn create_project(
    db: State<'_, AppDatabase>,
    name: String,
    color: String,
    description: Option<String>,
) -> Result<Vec<ProjectDto>, String> {
    task_service::create_project(&db, &name, &color, description)
}

#[tauri::command]
pub fn rename_project(
    db: State<'_, AppDatabase>,
    project_id: String,
    name: String,
) -> Result<Vec<ProjectDto>, String> {
    task_service::rename_project(&db, &project_id, &name)
}

#[tauri::command]
pub fn delete_project(
    db: State<'_, AppDatabase>,
    project_id: String,
) -> Result<InitialDataDto, String> {
    task_service::delete_project(&db, &project_id)
}

#[tauri::command]
pub fn create_milestone(
    db: State<'_, AppDatabase>,
    name: String,
    color: String,
    project_id: Option<String>,
    due_date: Option<String>,
) -> Result<Vec<MilestoneDto>, String> {
    task_service::create_milestone(&db, &name, &color, project_id, due_date)
}

#[tauri::command]
pub fn rename_milestone(
    db: State<'_, AppDatabase>,
    milestone_id: String,
    name: String,
) -> Result<Vec<MilestoneDto>, String> {
    task_service::rename_milestone(&db, &milestone_id, &name)
}

#[tauri::command]
pub fn delete_milestone(
    db: State<'_, AppDatabase>,
    milestone_id: String,
) -> Result<InitialDataDto, String> {
    task_service::delete_milestone(&db, &milestone_id)
}

#[tauri::command]
pub fn get_task_subtasks(
    db: State<'_, AppDatabase>,
    task_id: String,
) -> Result<Vec<SubtaskDto>, String> {
    task_service::get_task_subtasks(&db, &task_id)
}

#[tauri::command]
pub fn create_subtask(
    db: State<'_, AppDatabase>,
    task_id: String,
    title: String,
) -> Result<SubtaskDto, String> {
    task_service::create_subtask(&db, &task_id, &title)
}

#[tauri::command]
pub fn toggle_subtask(
    db: State<'_, AppDatabase>,
    subtask_id: String,
) -> Result<SubtaskDto, String> {
    task_service::toggle_subtask(&db, &subtask_id)
}

#[tauri::command]
pub fn rename_subtask(
    db: State<'_, AppDatabase>,
    subtask_id: String,
    title: String,
) -> Result<SubtaskDto, String> {
    task_service::rename_subtask(&db, &subtask_id, &title)
}

#[tauri::command]
pub fn delete_subtask(
    db: State<'_, AppDatabase>,
    subtask_id: String,
) -> Result<(), String> {
    task_service::delete_subtask(&db, &subtask_id)
}
