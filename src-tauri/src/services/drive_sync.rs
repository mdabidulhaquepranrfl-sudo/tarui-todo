use std::collections::HashMap;

use chrono::Utc;
use reqwest::multipart::{Form, Part};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::db::AppDatabase;
use crate::services::google_auth;

const DRIVE_FOLDER_NAME: &str = "Task Manager Data";
const DRIVE_SYNC_FILE_NAME: &str = "task-manager-sync.json";
const DRIVE_FILES_URL: &str = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_URL: &str = "https://www.googleapis.com/upload/drive/v3/files";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncStatusDto {
    pub last_synced_at: Option<String>,
    pub pending_changes: i64,
    pub last_error: Option<String>,
    pub folder_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SyncStatusItem {
    pub id: String,
    pub name: String,
    pub color: String,
    pub sort_order: i64,
    pub is_default: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SyncProjectItem {
    pub id: String,
    pub name: String,
    pub color: String,
    pub description: String,
    pub sort_order: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SyncMilestoneItem {
    pub id: String,
    pub name: String,
    pub color: String,
    pub project_id: Option<String>,
    pub due_date: Option<String>,
    pub sort_order: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SyncTaskItem {
    pub id: String,
    pub title: String,
    pub description: String,
    pub status_id: String,
    pub project_id: Option<String>,
    pub milestone_id: Option<String>,
    pub due_date: Option<String>,
    pub completed_at: Option<String>,
    pub sort_order: i64,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SyncSubtaskItem {
    pub id: String,
    pub task_id: String,
    pub title: String,
    pub is_completed: i64,
    pub sort_order: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SyncHistoryItem {
    pub id: String,
    pub task_id: String,
    pub from_status_id: Option<String>,
    pub to_status_id: Option<String>,
    pub time_spent_minutes: i64,
    pub changed_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncSnapshot {
    pub version: i64,
    pub revision: i64,
    pub updated_at: String,
    pub device_id: String,
    pub statuses: Vec<SyncStatusItem>,
    pub projects: Vec<SyncProjectItem>,
    pub milestones: Vec<SyncMilestoneItem>,
    pub tasks: Vec<SyncTaskItem>,
    pub subtasks: Vec<SyncSubtaskItem>,
    pub histories: Vec<SyncHistoryItem>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DriveFileListResponse {
    files: Vec<DriveFileMeta>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DriveFileMeta {
    id: String,
    modified_time: Option<String>,
}

fn get_meta(conn: &Connection, key: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT value FROM sync_metadata WHERE key = ?1",
        params![key],
        |row| row.get(0),
    )
    .optional()
    .map_err(|e| format!("Failed to read sync_metadata {key}: {e}"))
}

fn set_meta(conn: &Connection, key: &str, value: &str) -> Result<(), String> {
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO sync_metadata (key, value, updated_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![key, value, &now],
    )
    .map_err(|e| format!("Failed to write sync_metadata {key}: {e}"))?;
    Ok(())
}

pub fn get_sync_status(db: &AppDatabase) -> Result<SyncStatusDto, String> {
    db.with_conn(|conn| {
        let last_synced_at = get_meta(conn, "last_synced_at")?;
        let last_error = get_meta(conn, "last_sync_error")?;
        let pending_changes: i64 = conn
            .query_row("SELECT COUNT(*) FROM sync_queue", [], |row| row.get(0))
            .map_err(|e| format!("Failed to count pending sync items: {e}"))?;

        Ok(SyncStatusDto {
            last_synced_at,
            pending_changes,
            last_error,
            folder_name: DRIVE_FOLDER_NAME.to_string(),
        })
    })
}

fn export_local_snapshot(conn: &Connection, revision: i64) -> Result<SyncSnapshot, String> {
    let device_id = get_meta(conn, "device_id")?.unwrap_or_else(|| "unknown-device".to_string());

    let mut statuses_stmt = conn
        .prepare("SELECT id, name, color, sort_order, is_default, created_at, updated_at FROM statuses")
        .map_err(|e| format!("Failed to prepare status export: {e}"))?;
    let statuses = statuses_stmt
        .query_map([], |row| {
            Ok(SyncStatusItem {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
                sort_order: row.get(3)?,
                is_default: row.get(4)?,
                created_at: row.get(5)?,
                updated_at: row.get(6)?,
            })
        })
        .map_err(|e| format!("Failed to query status export: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read status export: {e}"))?;

    let mut projects_stmt = conn
        .prepare("SELECT id, name, color, description, sort_order, created_at, updated_at FROM projects")
        .map_err(|e| format!("Failed to prepare project export: {e}"))?;
    let projects = projects_stmt
        .query_map([], |row| {
            Ok(SyncProjectItem {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
                description: row.get(3)?,
                sort_order: row.get(4)?,
                created_at: row.get(5)?,
                updated_at: row.get(6)?,
            })
        })
        .map_err(|e| format!("Failed to query project export: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read project export: {e}"))?;

    let mut milestones_stmt = conn
        .prepare("SELECT id, name, color, project_id, due_date, sort_order, created_at, updated_at FROM milestones")
        .map_err(|e| format!("Failed to prepare milestone export: {e}"))?;
    let milestones = milestones_stmt
        .query_map([], |row| {
            Ok(SyncMilestoneItem {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
                project_id: row.get(3)?,
                due_date: row.get(4)?,
                sort_order: row.get(5)?,
                created_at: row.get(6)?,
                updated_at: row.get(7)?,
            })
        })
        .map_err(|e| format!("Failed to query milestone export: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read milestone export: {e}"))?;

    let mut tasks_stmt = conn
        .prepare(
            "SELECT id, title, description, status_id, project_id, milestone_id, due_date, completed_at, sort_order, created_at, updated_at, deleted_at
             FROM tasks",
        )
        .map_err(|e| format!("Failed to prepare task export: {e}"))?;
    let tasks = tasks_stmt
        .query_map([], |row| {
            Ok(SyncTaskItem {
                id: row.get(0)?,
                title: row.get(1)?,
                description: row.get(2)?,
                status_id: row.get(3)?,
                project_id: row.get(4)?,
                milestone_id: row.get(5)?,
                due_date: row.get(6)?,
                completed_at: row.get(7)?,
                sort_order: row.get(8)?,
                created_at: row.get(9)?,
                updated_at: row.get(10)?,
                deleted_at: row.get(11)?,
            })
        })
        .map_err(|e| format!("Failed to query task export: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read task export: {e}"))?;

    let mut subtasks_stmt = conn
        .prepare("SELECT id, task_id, title, is_completed, sort_order, created_at, updated_at FROM task_subtasks")
        .map_err(|e| format!("Failed to prepare subtask export: {e}"))?;
    let subtasks = subtasks_stmt
        .query_map([], |row| {
            Ok(SyncSubtaskItem {
                id: row.get(0)?,
                task_id: row.get(1)?,
                title: row.get(2)?,
                is_completed: row.get(3)?,
                sort_order: row.get(4)?,
                created_at: row.get(5)?,
                updated_at: row.get(6)?,
            })
        })
        .map_err(|e| format!("Failed to query subtask export: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read subtask export: {e}"))?;

    let mut hist_stmt = conn
        .prepare("SELECT id, task_id, from_status_id, to_status_id, time_spent_minutes, changed_at FROM task_status_histories")
        .map_err(|e| format!("Failed to prepare history export: {e}"))?;
    let histories = hist_stmt
        .query_map([], |row| {
            Ok(SyncHistoryItem {
                id: row.get(0)?,
                task_id: row.get(1)?,
                from_status_id: row.get(2)?,
                to_status_id: row.get(3)?,
                time_spent_minutes: row.get(4)?,
                changed_at: row.get(5)?,
            })
        })
        .map_err(|e| format!("Failed to query history export: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read history export: {e}"))?;

    Ok(SyncSnapshot {
        version: 1,
        revision,
        updated_at: Utc::now().to_rfc3339(),
        device_id,
        statuses,
        projects,
        milestones,
        tasks,
        subtasks,
        histories,
    })
}

fn lww_merge<T, FId, FUpdated>(local: Vec<T>, remote: Vec<T>, get_id: FId, get_updated: FUpdated) -> Vec<T>
where
    FId: Fn(&T) -> &str,
    FUpdated: Fn(&T) -> &str,
{
    let mut map: HashMap<String, T> = HashMap::new();
    for item in remote {
        map.insert(get_id(&item).to_string(), item);
    }
    for item in local {
        let key = get_id(&item).to_string();
        match map.get(&key) {
            Some(existing) if get_updated(existing) > get_updated(&item) => {}
            _ => {
                map.insert(key, item);
            }
        }
    }
    map.into_values().collect()
}

pub fn merge_snapshots(local: SyncSnapshot, remote: SyncSnapshot) -> SyncSnapshot {
    let statuses = lww_merge(
        local.statuses,
        remote.statuses,
        |s| &s.id,
        |s| &s.updated_at,
    );
    let projects = lww_merge(
        local.projects,
        remote.projects,
        |p| &p.id,
        |p| &p.updated_at,
    );
    let milestones = lww_merge(
        local.milestones,
        remote.milestones,
        |m| &m.id,
        |m| &m.updated_at,
    );
    let tasks = lww_merge(local.tasks, remote.tasks, |t| &t.id, |t| &t.updated_at);
    let subtasks = lww_merge(
        local.subtasks,
        remote.subtasks,
        |s| &s.id,
        |s| &s.updated_at,
    );

    let mut hist_map: HashMap<String, SyncHistoryItem> = HashMap::new();
    for h in remote.histories.into_iter().chain(local.histories.into_iter()) {
        hist_map.entry(h.id.clone()).or_insert(h);
    }

    SyncSnapshot {
        version: 1,
        revision: local.revision.max(remote.revision) + 1,
        updated_at: Utc::now().to_rfc3339(),
        device_id: local.device_id,
        statuses,
        projects,
        milestones,
        tasks,
        subtasks,
        histories: hist_map.into_values().collect(),
    }
}

pub fn apply_snapshot_to_db(conn: &mut Connection, snapshot: &SyncSnapshot) -> Result<(), String> {
    let tx = conn
        .transaction()
        .map_err(|e| format!("Failed to start apply_snapshot transaction: {e}"))?;

    for s in &snapshot.statuses {
        tx.execute(
            "INSERT INTO statuses (id, name, color, sort_order, is_default, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                color = excluded.color,
                sort_order = excluded.sort_order,
                is_default = excluded.is_default,
                updated_at = excluded.updated_at
             WHERE excluded.updated_at >= statuses.updated_at",
            params![
                &s.id,
                &s.name,
                &s.color,
                s.sort_order,
                s.is_default,
                &s.created_at,
                &s.updated_at
            ],
        )
        .map_err(|e| format!("Failed to merge status {}: {e}", s.id))?;
    }

    for p in &snapshot.projects {
        tx.execute(
            "INSERT INTO projects (id, name, color, description, sort_order, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                color = excluded.color,
                description = excluded.description,
                sort_order = excluded.sort_order,
                updated_at = excluded.updated_at
             WHERE excluded.updated_at >= projects.updated_at",
            params![
                &p.id,
                &p.name,
                &p.color,
                &p.description,
                p.sort_order,
                &p.created_at,
                &p.updated_at
            ],
        )
        .map_err(|e| format!("Failed to merge project {}: {e}", p.id))?;
    }

    for m in &snapshot.milestones {
        tx.execute(
            "INSERT INTO milestones (id, name, color, project_id, due_date, sort_order, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
             ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                color = excluded.color,
                project_id = excluded.project_id,
                due_date = excluded.due_date,
                sort_order = excluded.sort_order,
                updated_at = excluded.updated_at
             WHERE excluded.updated_at >= milestones.updated_at",
            params![
                &m.id,
                &m.name,
                &m.color,
                &m.project_id,
                &m.due_date,
                m.sort_order,
                &m.created_at,
                &m.updated_at
            ],
        )
        .map_err(|e| format!("Failed to merge milestone {}: {e}", m.id))?;
    }

    for t in &snapshot.tasks {
        tx.execute(
            "INSERT INTO tasks (id, title, description, status_id, project_id, milestone_id, due_date, completed_at, sort_order, created_at, updated_at, deleted_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
             ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                description = excluded.description,
                status_id = excluded.status_id,
                project_id = excluded.project_id,
                milestone_id = excluded.milestone_id,
                due_date = excluded.due_date,
                completed_at = excluded.completed_at,
                sort_order = excluded.sort_order,
                updated_at = excluded.updated_at,
                deleted_at = excluded.deleted_at
             WHERE excluded.updated_at >= tasks.updated_at",
            params![
                &t.id,
                &t.title,
                &t.description,
                &t.status_id,
                &t.project_id,
                &t.milestone_id,
                &t.due_date,
                &t.completed_at,
                t.sort_order,
                &t.created_at,
                &t.updated_at,
                &t.deleted_at
            ],
        )
        .map_err(|e| format!("Failed to merge task {}: {e}", t.id))?;
    }

    for s in &snapshot.subtasks {
        tx.execute(
            "INSERT INTO task_subtasks (id, task_id, title, is_completed, sort_order, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                is_completed = excluded.is_completed,
                sort_order = excluded.sort_order,
                updated_at = excluded.updated_at
             WHERE excluded.updated_at >= task_subtasks.updated_at",
            params![
                &s.id,
                &s.task_id,
                &s.title,
                s.is_completed,
                s.sort_order,
                &s.created_at,
                &s.updated_at
            ],
        )
        .map_err(|e| format!("Failed to merge subtask {}: {e}", s.id))?;
    }

    for h in &snapshot.histories {
        tx.execute(
            "INSERT INTO task_status_histories (id, task_id, from_status_id, to_status_id, time_spent_minutes, changed_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(id) DO NOTHING",
            params![
                &h.id,
                &h.task_id,
                &h.from_status_id,
                &h.to_status_id,
                h.time_spent_minutes,
                &h.changed_at
            ],
        )
        .map_err(|e| format!("Failed to merge history {}: {e}", h.id))?;
    }

    tx.commit()
        .map_err(|e| format!("Failed to commit merged snapshot: {e}"))?;
    Ok(())
}

async fn ensure_drive_folder(http: &reqwest::Client, token: &str) -> Result<String, String> {
    let query = format!(
        "name = '{DRIVE_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
    );
    let resp = http
        .get(DRIVE_FILES_URL)
        .bearer_auth(token)
        .query(&[("q", query.as_str()), ("fields", "files(id,modifiedTime)"), ("pageSize", "1")])
        .send()
        .await
        .map_err(|e| format!("Failed to search Drive folder: {e}"))?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Drive folder lookup failed: {body}"));
    }

    let list: DriveFileListResponse = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Drive folder list: {e}"))?;

    if let Some(folder) = list.files.into_iter().next() {
        return Ok(folder.id);
    }

    let create_resp = http
        .post(DRIVE_FILES_URL)
        .bearer_auth(token)
        .json(&serde_json::json!({
            "name": DRIVE_FOLDER_NAME,
            "mimeType": "application/vnd.google-apps.folder"
        }))
        .send()
        .await
        .map_err(|e| format!("Failed to create Drive folder: {e}"))?;

    if !create_resp.status().is_success() {
        let body = create_resp.text().await.unwrap_or_default();
        return Err(format!("Drive folder creation failed: {body}"));
    }

    let created: DriveFileMeta = create_resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse created Drive folder: {e}"))?;
    Ok(created.id)
}

async fn find_sync_file(
    http: &reqwest::Client,
    token: &str,
    folder_id: &str,
) -> Result<Option<DriveFileMeta>, String> {
    let query = format!(
        "name = '{DRIVE_SYNC_FILE_NAME}' and '{folder_id}' in parents and trashed = false"
    );
    let resp = http
        .get(DRIVE_FILES_URL)
        .bearer_auth(token)
        .query(&[("q", query.as_str()), ("fields", "files(id,modifiedTime)"), ("pageSize", "1")])
        .send()
        .await
        .map_err(|e| format!("Failed to search sync file on Drive: {e}"))?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Drive sync file lookup failed: {body}"));
    }

    let list: DriveFileListResponse = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Drive file list: {e}"))?;
    Ok(list.files.into_iter().next())
}

async fn download_sync_file(
    http: &reqwest::Client,
    token: &str,
    file_id: &str,
) -> Result<SyncSnapshot, String> {
    let url = format!("{DRIVE_FILES_URL}/{file_id}");
    let resp = http
        .get(&url)
        .bearer_auth(token)
        .query(&[("alt", "media")])
        .send()
        .await
        .map_err(|e| format!("Failed to download sync snapshot: {e}"))?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Drive download failed: {body}"));
    }

    resp.json::<SyncSnapshot>()
        .await
        .map_err(|e| format!("Failed to parse remote sync snapshot: {e}"))
}

async fn upload_sync_file(
    http: &reqwest::Client,
    token: &str,
    folder_id: &str,
    existing_file_id: Option<&str>,
    snapshot: &SyncSnapshot,
) -> Result<DriveFileMeta, String> {
    let json_bytes = serde_json::to_vec(snapshot)
        .map_err(|e| format!("Failed to serialize sync snapshot: {e}"))?;

    if let Some(file_id) = existing_file_id {
        let url = format!("{DRIVE_UPLOAD_URL}/{file_id}");
        let resp = http
            .patch(&url)
            .bearer_auth(token)
            .query(&[("uploadType", "media"), ("fields", "id,modifiedTime")])
            .header("Content-Type", "application/json")
            .body(json_bytes)
            .send()
            .await
            .map_err(|e| format!("Failed to update Drive sync file: {e}"))?;

        if !resp.status().is_success() {
            let body = resp.text().await.unwrap_or_default();
            return Err(format!("Drive update failed: {body}"));
        }
        return resp
            .json::<DriveFileMeta>()
            .await
            .map_err(|e| format!("Failed to parse Drive update response: {e}"));
    }

    let metadata = serde_json::json!({
        "name": DRIVE_SYNC_FILE_NAME,
        "parents": [folder_id]
    })
    .to_string();

    let form = Form::new()
        .part(
            "metadata",
            Part::text(metadata)
                .mime_str("application/json; charset=UTF-8")
                .map_err(|e| e.to_string())?,
        )
        .part(
            "file",
            Part::bytes(json_bytes)
                .mime_str("application/json")
                .map_err(|e| e.to_string())?,
        );

    let resp = http
        .post(DRIVE_UPLOAD_URL)
        .bearer_auth(token)
        .query(&[("uploadType", "multipart"), ("fields", "id,modifiedTime")])
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("Failed to upload new Drive sync file: {e}"))?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Drive upload failed: {body}"));
    }
    resp.json::<DriveFileMeta>()
        .await
        .map_err(|e| format!("Failed to parse Drive upload response: {e}"))
}

pub async fn sync_now(db: &AppDatabase) -> Result<SyncStatusDto, String> {
    let result = sync_now_inner(db).await;
    if let Err(ref err) = result {
        let _ = db.with_conn(|conn| {
            let _ = conn.execute(
                "UPDATE sync_queue SET retry_count = retry_count + 1, last_error = ?1",
                params![err],
            );
            set_meta(conn, "last_sync_error", err)
        });
    }
    result
}

async fn sync_now_inner(db: &AppDatabase) -> Result<SyncStatusDto, String> {
    let token = google_auth::get_valid_access_token().await?;
    let http = reqwest::Client::new();

    let folder_id = ensure_drive_folder(&http, &token).await?;
    let remote_meta = find_sync_file(&http, &token, &folder_id).await?;

    let (local_revision, last_modified, pending_count) = db.with_conn(|conn| {
        let rev = get_meta(conn, "sync_revision")?
            .and_then(|v| v.parse::<i64>().ok())
            .unwrap_or(0);
        let modified = get_meta(conn, "drive_modified_time")?;
        let pending: i64 = conn
            .query_row("SELECT COUNT(*) FROM sync_queue", [], |row| row.get(0))
            .map_err(|e| format!("Failed to count sync_queue: {e}"))?;
        Ok((rev, modified, pending))
    })?;

    let now = Utc::now().to_rfc3339();

    match remote_meta {
        Some(meta) => {
            let remote_changed = meta.modified_time != last_modified;
            if !remote_changed && pending_count == 0 {
                db.with_conn(|conn| {
                    set_meta(conn, "last_synced_at", &now)?;
                    set_meta(conn, "last_sync_error", "")
                })?;
                return get_sync_status(db);
            }

            let remote_snapshot = download_sync_file(&http, &token, &meta.id).await?;
            let local_snapshot = db.with_conn(|conn| export_local_snapshot(conn, local_revision))?;
            let merged = merge_snapshots(local_snapshot, remote_snapshot);

            db.with_conn(|conn| apply_snapshot_to_db(conn, &merged))?;

            let new_modified = if pending_count > 0 {
                let uploaded = upload_sync_file(
                    &http,
                    &token,
                    &folder_id,
                    Some(&meta.id),
                    &merged,
                )
                .await?;
                uploaded.modified_time
            } else {
                meta.modified_time
            };

            db.with_conn(|conn| {
                conn.execute("DELETE FROM sync_queue", [])
                    .map_err(|e| format!("Failed to clear sync_queue: {e}"))?;
                set_meta(conn, "sync_revision", &merged.revision.to_string())?;
                if let Some(m) = new_modified {
                    set_meta(conn, "drive_modified_time", &m)?;
                }
                set_meta(conn, "last_synced_at", &now)?;
                set_meta(conn, "last_sync_error", "")
            })?;
        }
        None => {
            let local_snapshot = db.with_conn(|conn| export_local_snapshot(conn, local_revision + 1))?;
            let uploaded = upload_sync_file(&http, &token, &folder_id, None, &local_snapshot).await?;

            db.with_conn(|conn| {
                conn.execute("DELETE FROM sync_queue", [])
                    .map_err(|e| format!("Failed to clear sync_queue: {e}"))?;
                set_meta(conn, "sync_revision", &local_snapshot.revision.to_string())?;
                if let Some(m) = uploaded.modified_time {
                    set_meta(conn, "drive_modified_time", &m)?;
                }
                set_meta(conn, "last_synced_at", &now)?;
                set_meta(conn, "last_sync_error", "")
            })?;
        }
    }

    get_sync_status(db)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::task_service::{
        create_task, delete_task, load_initial_data, move_task_to_status, CreateTaskInput,
    };

    #[test]
    fn lww_merge_handles_conflicts_deletes_and_reinstall_restore() {
        let db1 = AppDatabase::open_in_memory().unwrap();
        let t1 = create_task(
            &db1,
            CreateTaskInput {
                title: "PC1 Task".to_string(),
                description: None,
                status_id: None,
                due_date: None,
            },
        )
        .unwrap();
        move_task_to_status(&db1, &t1.id, "status-in-progress", Some(20)).unwrap();

        let snap_pc1 = db1.with_conn(|conn| export_local_snapshot(conn, 1)).unwrap();

        // Fresh PC2 (reinstall) applies PC1 snapshot
        let db2 = AppDatabase::open_in_memory().unwrap();
        db2.with_conn(|conn| apply_snapshot_to_db(conn, &snap_pc1)).unwrap();

        let restored = load_initial_data(&db2).unwrap();
        assert_eq!(restored.tasks.len(), 1);
        assert_eq!(restored.tasks[0].title, "PC1 Task");
        assert_eq!(restored.tasks[0].total_minutes, 20);

        // PC1 deletes task; PC2 had older snapshot -> merged keeps tombstone
        delete_task(&db1, &t1.id).unwrap();
        let snap_pc1_after_delete = db1.with_conn(|conn| export_local_snapshot(conn, 2)).unwrap();
        let merged = merge_snapshots(snap_pc1_after_delete, snap_pc1);
        db2.with_conn(|conn| apply_snapshot_to_db(conn, &merged)).unwrap();

        let after_sync = load_initial_data(&db2).unwrap();
        assert!(after_sync.tasks.is_empty());
    }
}
