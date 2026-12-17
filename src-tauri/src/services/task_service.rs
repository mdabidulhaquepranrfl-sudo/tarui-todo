use std::collections::HashMap;

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::db::AppDatabase;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TaskDto {
    pub id: String,
    pub title: String,
    pub description: String,
    pub status_id: String,
    pub project_id: Option<String>,
    pub milestone_id: Option<String>,
    pub due_date: Option<String>,
    pub completed_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub order: i64,
    pub total_minutes: i64,
    pub subtask_total: i64,
    pub subtask_completed: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectDto {
    pub id: String,
    pub name: String,
    pub color: String,
    pub description: String,
    pub order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MilestoneDto {
    pub id: String,
    pub name: String,
    pub color: String,
    pub project_id: Option<String>,
    pub due_date: Option<String>,
    pub order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SubtaskDto {
    pub id: String,
    pub task_id: String,
    pub title: String,
    pub is_completed: bool,
    pub order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StatusHistoryEntryDto {
    pub id: String,
    pub task_id: String,
    pub from_status_id: Option<String>,
    pub to_status_id: Option<String>,
    pub time_spent_minutes: i64,
    pub changed_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StatusTimeSummaryDto {
    pub status_id: String,
    pub minutes: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TaskHistoryDto {
    pub task_id: String,
    pub total_minutes: i64,
    pub by_status: Vec<StatusTimeSummaryDto>,
    pub history: Vec<StatusHistoryEntryDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StatusDto {
    pub id: String,
    pub name: String,
    pub color: String,
    pub order: i64,
    pub is_default: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InitialDataDto {
    pub statuses: Vec<StatusDto>,
    pub projects: Vec<ProjectDto>,
    pub milestones: Vec<MilestoneDto>,
    pub tasks: Vec<TaskDto>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTaskInput {
    pub title: String,
    pub description: Option<String>,
    pub status_id: Option<String>,
    pub due_date: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateTaskInput {
    pub title: Option<String>,
    pub description: Option<String>,
    pub status_id: Option<String>,
    pub project_id: Option<Option<String>>,
    pub milestone_id: Option<Option<String>>,
    pub due_date: Option<Option<String>>,
}

fn validate_non_empty(value: &str, field: &str) -> Result<String, String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Err(format!("{field} cannot be empty"));
    }
    if trimmed.len() > 500 {
        return Err(format!("{field} exceeds maximum length of 500 characters"));
    }
    Ok(trimmed.to_string())
}

fn validate_color(color: &str) -> Result<String, String> {
    let trimmed = color.trim();
    let valid_hex = trimmed.starts_with('#')
        && (trimmed.len() == 7 || trimmed.len() == 4)
        && trimmed[1..].chars().all(|c| c.is_ascii_hexdigit());
    if !valid_hex {
        return Err("Invalid hex color format".to_string());
    }
    Ok(trimmed.to_string())
}

fn enqueue_sync(
    tx: &Connection,
    entity_type: &str,
    entity_id: &str,
    operation: &str,
    payload: &serde_json::Value,
    now: &str,
) -> Result<(), String> {
    tx.execute(
        "INSERT INTO sync_queue (id, entity_type, entity_id, operation, payload, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            Uuid::new_v4().to_string(),
            entity_type,
            entity_id,
            operation,
            payload.to_string(),
            now
        ],
    )
    .map_err(|e| format!("Failed to enqueue sync operation: {e}"))?;
    Ok(())
}

fn fetch_statuses(conn: &Connection) -> Result<Vec<StatusDto>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, name, color, sort_order, is_default
             FROM statuses
             ORDER BY sort_order ASC, created_at ASC",
        )
        .map_err(|e| format!("Failed to prepare status query: {e}"))?;

    let rows = stmt
        .query_map([], |row| {
            Ok(StatusDto {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
                order: row.get(3)?,
                is_default: row.get::<_, i64>(4)? != 0,
            })
        })
        .map_err(|e| format!("Failed to query statuses: {e}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read status row: {e}"))
}

fn fetch_projects(conn: &Connection) -> Result<Vec<ProjectDto>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, name, color, description, sort_order
             FROM projects
             ORDER BY sort_order ASC, created_at ASC",
        )
        .map_err(|e| format!("Failed to prepare project query: {e}"))?;

    let rows = stmt
        .query_map([], |row| {
            Ok(ProjectDto {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
                description: row.get(3)?,
                order: row.get(4)?,
            })
        })
        .map_err(|e| format!("Failed to query projects: {e}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read project row: {e}"))
}

fn fetch_milestones(conn: &Connection) -> Result<Vec<MilestoneDto>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, name, color, project_id, due_date, sort_order
             FROM milestones
             ORDER BY sort_order ASC, created_at ASC",
        )
        .map_err(|e| format!("Failed to prepare milestone query: {e}"))?;

    let rows = stmt
        .query_map([], |row| {
            Ok(MilestoneDto {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
                project_id: row.get(3)?,
                due_date: row.get(4)?,
                order: row.get(5)?,
            })
        })
        .map_err(|e| format!("Failed to query milestones: {e}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read milestone row: {e}"))
}

fn map_task_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<TaskDto> {
    Ok(TaskDto {
        id: row.get(0)?,
        title: row.get(1)?,
        description: row.get(2)?,
        status_id: row.get(3)?,
        project_id: row.get(4)?,
        milestone_id: row.get(5)?,
        due_date: row.get(6)?,
        completed_at: row.get(7)?,
        created_at: row.get(8)?,
        updated_at: row.get(9)?,
        order: row.get(10)?,
        total_minutes: row.get(11)?,
        subtask_total: row.get(12)?,
        subtask_completed: row.get(13)?,
    })
}

fn fetch_task_by_id(conn: &Connection, task_id: &str) -> Result<TaskDto, String> {
    conn.query_row(
        "SELECT t.id, t.title, t.description, t.status_id, t.project_id, t.milestone_id, t.due_date, t.completed_at, t.created_at, t.updated_at, t.sort_order,
                COALESCE((SELECT SUM(h.time_spent_minutes) FROM task_status_histories h WHERE h.task_id = t.id), 0) AS total_minutes,
                (SELECT COUNT(*) FROM task_subtasks s WHERE s.task_id = t.id) AS subtask_total,
                (SELECT COUNT(*) FROM task_subtasks s WHERE s.task_id = t.id AND s.is_completed = 1) AS subtask_completed
         FROM tasks t
         WHERE t.id = ?1 AND t.deleted_at IS NULL",
        params![task_id],
        map_task_row,
    )
    .optional()
    .map_err(|e| format!("Failed to load task: {e}"))?
    .ok_or_else(|| "Task not found".to_string())
}

fn fetch_tasks(conn: &Connection) -> Result<Vec<TaskDto>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT t.id, t.title, t.description, t.status_id, t.project_id, t.milestone_id, t.due_date, t.completed_at, t.created_at, t.updated_at, t.sort_order,
                    COALESCE((SELECT SUM(h.time_spent_minutes) FROM task_status_histories h WHERE h.task_id = t.id), 0) AS total_minutes,
                    (SELECT COUNT(*) FROM task_subtasks s WHERE s.task_id = t.id) AS subtask_total,
                    (SELECT COUNT(*) FROM task_subtasks s WHERE s.task_id = t.id AND s.is_completed = 1) AS subtask_completed
             FROM tasks t
             WHERE t.deleted_at IS NULL
             ORDER BY t.sort_order ASC, t.created_at ASC",
        )
        .map_err(|e| format!("Failed to prepare task query: {e}"))?;

    let rows = stmt
        .query_map([], map_task_row)
        .map_err(|e| format!("Failed to query tasks: {e}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read task row: {e}"))
}

fn record_status_history(
    tx: &Connection,
    task_id: &str,
    from_status_id: Option<&str>,
    to_status_id: Option<&str>,
    time_spent_minutes: i64,
    changed_at: &str,
) -> Result<StatusHistoryEntryDto, String> {
    let entry = StatusHistoryEntryDto {
        id: Uuid::new_v4().to_string(),
        task_id: task_id.to_string(),
        from_status_id: from_status_id.map(str::to_string),
        to_status_id: to_status_id.map(str::to_string),
        time_spent_minutes,
        changed_at: changed_at.to_string(),
    };

    tx.execute(
        "INSERT INTO task_status_histories (id, task_id, from_status_id, to_status_id, time_spent_minutes, changed_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            &entry.id,
            &entry.task_id,
            &entry.from_status_id,
            &entry.to_status_id,
            entry.time_spent_minutes,
            &entry.changed_at
        ],
    )
    .map_err(|e| format!("Failed to record status history: {e}"))?;

    enqueue_sync(
        tx,
        "task_status_history",
        &entry.id,
        "upsert",
        &serde_json::to_value(&entry).unwrap_or_default(),
        changed_at,
    )?;

    Ok(entry)
}

fn build_task_history(conn: &Connection, task_id: &str) -> Result<TaskHistoryDto, String> {
    let _ = fetch_task_by_id(conn, task_id)?;

    let mut stmt = conn
        .prepare(
            "SELECT id, task_id, from_status_id, to_status_id, time_spent_minutes, changed_at
             FROM task_status_histories
             WHERE task_id = ?1
             ORDER BY changed_at DESC, rowid DESC",
        )
        .map_err(|e| format!("Failed to prepare task history query: {e}"))?;

    let history = stmt
        .query_map(params![task_id], |row| {
            Ok(StatusHistoryEntryDto {
                id: row.get(0)?,
                task_id: row.get(1)?,
                from_status_id: row.get(2)?,
                to_status_id: row.get(3)?,
                time_spent_minutes: row.get(4)?,
                changed_at: row.get(5)?,
            })
        })
        .map_err(|e| format!("Failed to query task history: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read task history row: {e}"))?;

    let mut total_minutes = 0_i64;
    let mut totals_map: HashMap<String, i64> = HashMap::new();
    for entry in &history {
        if entry.time_spent_minutes > 0 {
            total_minutes += entry.time_spent_minutes;
            if let Some(status_id) = entry.from_status_id.as_ref().or(entry.to_status_id.as_ref()) {
                *totals_map.entry(status_id.clone()).or_insert(0) += entry.time_spent_minutes;
            }
        }
    }

    let statuses = fetch_statuses(conn)?;
    let mut by_status = Vec::new();
    for status in &statuses {
        if let Some(minutes) = totals_map.remove(&status.id) {
            by_status.push(StatusTimeSummaryDto {
                status_id: status.id.clone(),
                minutes,
            });
        }
    }
    let mut remaining: Vec<_> = totals_map
        .into_iter()
        .map(|(status_id, minutes)| StatusTimeSummaryDto { status_id, minutes })
        .collect();
    remaining.sort_by(|a, b| a.status_id.cmp(&b.status_id));
    by_status.extend(remaining);

    Ok(TaskHistoryDto {
        task_id: task_id.to_string(),
        total_minutes,
        by_status,
        history,
    })
}

pub fn load_initial_data(db: &AppDatabase) -> Result<InitialDataDto, String> {
    db.with_conn(|conn| {
        let statuses = fetch_statuses(conn)?;
        let projects = fetch_projects(conn)?;
        let milestones = fetch_milestones(conn)?;
        let tasks = fetch_tasks(conn)?;
        Ok(InitialDataDto {
            statuses,
            projects,
            milestones,
            tasks,
        })
    })
}

pub fn create_task(db: &AppDatabase, input: CreateTaskInput) -> Result<TaskDto, String> {
    let title = validate_non_empty(&input.title, "Task title")?;
    let description = input.description.unwrap_or_default().trim().to_string();
    let due_date = input
        .due_date
        .map(|d| d.trim().to_string())
        .filter(|d| !d.is_empty());

    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start create_task transaction: {e}"))?;

        let status_id = match input.status_id {
            Some(id) => {
                let exists: i64 = tx
                    .query_row(
                        "SELECT COUNT(*) FROM statuses WHERE id = ?1",
                        params![&id],
                        |row| row.get(0),
                    )
                    .map_err(|e| format!("Failed to validate status: {e}"))?;
                if exists == 0 {
                    return Err("Target status does not exist".to_string());
                }
                id
            }
            None => tx
                .query_row(
                    "SELECT id FROM statuses ORDER BY is_default DESC, sort_order ASC LIMIT 1",
                    [],
                    |row| row.get(0),
                )
                .map_err(|e| format!("Failed to find default status: {e}"))?,
        };

        let next_order: i64 = tx
            .query_row(
                "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM tasks WHERE deleted_at IS NULL",
                [],
                |row| row.get(0),
            )
            .map_err(|e| format!("Failed to compute task sort order: {e}"))?;

        let task = TaskDto {
            id: format!("task-{}", Uuid::new_v4()),
            title,
            description,
            status_id,
            project_id: None,
            milestone_id: None,
            due_date,
            completed_at: None,
            created_at: now.clone(),
            updated_at: now.clone(),
            order: next_order,
            total_minutes: 0,
            subtask_total: 0,
            subtask_completed: 0,
        };

        tx.execute(
            "INSERT INTO tasks (id, title, description, status_id, due_date, completed_at, sort_order, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, NULL, ?6, ?7, ?8)",
            params![
                &task.id,
                &task.title,
                &task.description,
                &task.status_id,
                &task.due_date,
                task.order,
                &task.created_at,
                &task.updated_at
            ],
        )
        .map_err(|e| format!("Failed to insert task: {e}"))?;

        record_status_history(&tx, &task.id, None, Some(&task.status_id), 0, &now)?;

        enqueue_sync(
            &tx,
            "task",
            &task.id,
            "upsert",
            &serde_json::to_value(&task).unwrap_or_default(),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit create_task: {e}"))?;
        Ok(task)
    })
}

pub fn update_task(
    db: &AppDatabase,
    task_id: &str,
    input: UpdateTaskInput,
) -> Result<TaskDto, String> {
    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start update_task transaction: {e}"))?;

        let existing = fetch_task_by_id(&tx, task_id)?;

        let next_title = match input.title {
            Some(t) => validate_non_empty(&t, "Task title")?,
            None => existing.title.clone(),
        };
        let next_description = match input.description {
            Some(d) => d.trim().to_string(),
            None => existing.description.clone(),
        };
        let next_due_date = match input.due_date {
            Some(opt) => opt.map(|d| d.trim().to_string()).filter(|d| !d.is_empty()),
            None => existing.due_date.clone(),
        };
        let next_status_id = match input.status_id {
            Some(ref s) => {
                let exists: i64 = tx
                    .query_row(
                        "SELECT COUNT(*) FROM statuses WHERE id = ?1",
                        params![s],
                        |row| row.get(0),
                    )
                    .map_err(|e| format!("Failed to validate status: {e}"))?;
                if exists == 0 {
                    return Err("Target status does not exist".to_string());
                }
                s.clone()
            }
            None => existing.status_id.clone(),
        };

        let next_project_id = match input.project_id {
            Some(Some(ref pid)) => {
                let exists: i64 = tx
                    .query_row(
                        "SELECT COUNT(*) FROM projects WHERE id = ?1",
                        params![pid],
                        |row| row.get(0),
                    )
                    .map_err(|e| format!("Failed to validate project: {e}"))?;
                if exists == 0 {
                    return Err("Target project does not exist".to_string());
                }
                Some(pid.clone())
            }
            Some(None) => None,
            None => existing.project_id.clone(),
        };
        let next_milestone_id = match input.milestone_id {
            Some(Some(ref mid)) => {
                let exists: i64 = tx
                    .query_row(
                        "SELECT COUNT(*) FROM milestones WHERE id = ?1",
                        params![mid],
                        |row| row.get(0),
                    )
                    .map_err(|e| format!("Failed to validate milestone: {e}"))?;
                if exists == 0 {
                    return Err("Target milestone does not exist".to_string());
                }
                Some(mid.clone())
            }
            Some(None) => None,
            None => existing.milestone_id.clone(),
        };

        tx.execute(
            "UPDATE tasks
             SET title = ?1, description = ?2, status_id = ?3, project_id = ?4, milestone_id = ?5, due_date = ?6, updated_at = ?7
             WHERE id = ?8",
            params![
                &next_title,
                &next_description,
                &next_status_id,
                &next_project_id,
                &next_milestone_id,
                &next_due_date,
                &now,
                task_id
            ],
        )
        .map_err(|e| format!("Failed to update task: {e}"))?;

        if next_status_id != existing.status_id {
            record_status_history(
                &tx,
                task_id,
                Some(&existing.status_id),
                Some(&next_status_id),
                0,
                &now,
            )?;
        }

        let updated = TaskDto {
            id: existing.id,
            title: next_title,
            description: next_description,
            status_id: next_status_id,
            project_id: next_project_id,
            milestone_id: next_milestone_id,
            due_date: next_due_date,
            completed_at: existing.completed_at,
            created_at: existing.created_at,
            updated_at: now.clone(),
            order: existing.order,
            total_minutes: existing.total_minutes,
            subtask_total: existing.subtask_total,
            subtask_completed: existing.subtask_completed,
        };

        enqueue_sync(
            &tx,
            "task",
            &updated.id,
            "upsert",
            &serde_json::to_value(&updated).unwrap_or_default(),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit update_task: {e}"))?;
        Ok(updated)
    })
}

pub fn move_task_to_status(
    db: &AppDatabase,
    task_id: &str,
    next_status_id: &str,
    time_spent_minutes: Option<i64>,
) -> Result<TaskDto, String> {
    let minutes = time_spent_minutes.unwrap_or(0);
    if minutes < 0 {
        return Err("Time spent cannot be negative".to_string());
    }

    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start move_task transaction: {e}"))?;

        let existing = fetch_task_by_id(&tx, task_id)?;

        if existing.status_id == next_status_id {
            return Ok(existing);
        }

        let status_exists: i64 = tx
            .query_row(
                "SELECT COUNT(*) FROM statuses WHERE id = ?1",
                params![next_status_id],
                |row| row.get(0),
            )
            .map_err(|e| format!("Failed to check target status: {e}"))?;
        if status_exists == 0 {
            return Err("Target status does not exist".to_string());
        }

        tx.execute(
            "UPDATE tasks SET status_id = ?1, updated_at = ?2 WHERE id = ?3",
            params![next_status_id, &now, task_id],
        )
        .map_err(|e| format!("Failed to move task: {e}"))?;

        record_status_history(
            &tx,
            task_id,
            Some(&existing.status_id),
            Some(next_status_id),
            minutes,
            &now,
        )?;

        let updated = TaskDto {
            status_id: next_status_id.to_string(),
            updated_at: now.clone(),
            total_minutes: existing.total_minutes + minutes,
            ..existing
        };

        enqueue_sync(
            &tx,
            "task",
            &updated.id,
            "upsert",
            &serde_json::to_value(&updated).unwrap_or_default(),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit move_task: {e}"))?;
        Ok(updated)
    })
}

pub fn toggle_complete_task(db: &AppDatabase, task_id: &str) -> Result<TaskDto, String> {
    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start toggle_complete transaction: {e}"))?;

        let existing = fetch_task_by_id(&tx, task_id)?;

        let next_completed_at = if existing.completed_at.is_some() {
            None
        } else {
            Some(now.clone())
        };

        tx.execute(
            "UPDATE tasks SET completed_at = ?1, updated_at = ?2 WHERE id = ?3",
            params![&next_completed_at, &now, task_id],
        )
        .map_err(|e| format!("Failed to toggle task completion: {e}"))?;

        let updated = TaskDto {
            completed_at: next_completed_at,
            updated_at: now.clone(),
            ..existing
        };

        enqueue_sync(
            &tx,
            "task",
            &updated.id,
            "upsert",
            &serde_json::to_value(&updated).unwrap_or_default(),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit toggle_complete: {e}"))?;
        Ok(updated)
    })
}

pub fn restore_task(
    db: &AppDatabase,
    task_id: &str,
    target_status_id: Option<String>,
) -> Result<TaskDto, String> {
    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start restore_task transaction: {e}"))?;

        let existing = fetch_task_by_id(&tx, task_id)?;
        let next_status_id = match target_status_id {
            Some(ref sid) => {
                let status_exists: i64 = tx
                    .query_row(
                        "SELECT COUNT(*) FROM statuses WHERE id = ?1",
                        params![sid],
                        |row| row.get(0),
                    )
                    .map_err(|e| format!("Failed to validate target status: {e}"))?;
                if status_exists == 0 {
                    return Err("Target status does not exist".to_string());
                }
                sid.clone()
            }
            None => existing.status_id.clone(),
        };

        tx.execute(
            "UPDATE tasks SET completed_at = NULL, status_id = ?1, updated_at = ?2 WHERE id = ?3",
            params![&next_status_id, &now, task_id],
        )
        .map_err(|e| format!("Failed to restore task: {e}"))?;

        if next_status_id != existing.status_id {
            record_status_history(
                &tx,
                task_id,
                Some(&existing.status_id),
                Some(&next_status_id),
                0,
                &now,
            )?;
        }

        let updated = TaskDto {
            completed_at: None,
            status_id: next_status_id,
            updated_at: now.clone(),
            ..existing
        };

        enqueue_sync(
            &tx,
            "task",
            &updated.id,
            "upsert",
            &serde_json::to_value(&updated).unwrap_or_default(),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit restore_task: {e}"))?;
        Ok(updated)
    })
}

pub fn get_task_history(db: &AppDatabase, task_id: &str) -> Result<TaskHistoryDto, String> {
    db.with_conn(|conn| build_task_history(conn, task_id))
}

pub fn add_manual_time_entry(
    db: &AppDatabase,
    task_id: &str,
    status_id: &str,
    minutes: i64,
    spent_date: Option<String>,
) -> Result<TaskHistoryDto, String> {
    if minutes <= 0 {
        return Err("Time spent must be greater than 0 minutes".to_string());
    }

    let changed_at = match spent_date
        .map(|d| d.trim().to_string())
        .filter(|d| !d.is_empty())
    {
        Some(date_str) => {
            let parsed = chrono::NaiveDate::parse_from_str(&date_str, "%Y-%m-%d")
                .map_err(|_| "Invalid date format (expected YYYY-MM-DD)".to_string())?;
            let today = Utc::now().date_naive();
            if parsed == today {
                Utc::now().to_rfc3339()
            } else {
                format!("{date_str}T12:00:00+00:00")
            }
        }
        None => Utc::now().to_rfc3339(),
    };

    db.with_conn(|conn| {
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start manual time entry transaction: {e}"))?;

        let _ = fetch_task_by_id(&tx, task_id)?;

        let status_exists: i64 = tx
            .query_row(
                "SELECT COUNT(*) FROM statuses WHERE id = ?1",
                params![status_id],
                |row| row.get(0),
            )
            .map_err(|e| format!("Failed to validate status: {e}"))?;
        if status_exists == 0 {
            return Err("Target status does not exist".to_string());
        }

        record_status_history(
            &tx,
            task_id,
            Some(status_id),
            Some(status_id),
            minutes,
            &changed_at,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit manual time entry: {e}"))?;

        build_task_history(conn, task_id)
    })
}

pub fn delete_task(db: &AppDatabase, task_id: &str) -> Result<(), String> {
    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start delete_task transaction: {e}"))?;

        let affected = tx
            .execute(
                "UPDATE tasks SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2 AND deleted_at IS NULL",
                params![&now, task_id],
            )
            .map_err(|e| format!("Failed to delete task: {e}"))?;

        if affected == 0 {
            return Err("Task not found".to_string());
        }

        enqueue_sync(
            &tx,
            "task",
            task_id,
            "delete",
            &serde_json::json!({ "id": task_id, "deletedAt": &now }),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit delete_task: {e}"))?;
        Ok(())
    })
}

const FIRST_STATUS_ID: &str = "status-todo";

fn is_pinned_status(status_id: &str) -> bool {
    status_id == FIRST_STATUS_ID
}

pub fn create_status(
    db: &AppDatabase,
    name: &str,
    color: &str,
) -> Result<Vec<StatusDto>, String> {
    let valid_name = validate_non_empty(name, "Status name")?;
    let valid_color = validate_color(color)?;

    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start create_status transaction: {e}"))?;

        let next_order: i64 = tx
            .query_row(
                "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM statuses",
                [],
                |row| row.get(0),
            )
            .map_err(|e| format!("Failed to compute status sort order: {e}"))?;

        let status = StatusDto {
            id: format!("status-{}", Uuid::new_v4()),
            name: valid_name,
            color: valid_color,
            order: next_order,
            is_default: false,
        };

        tx.execute(
            "INSERT INTO statuses (id, name, color, sort_order, is_default, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6)",
            params![
                &status.id,
                &status.name,
                &status.color,
                status.order,
                &now,
                &now
            ],
        )
        .map_err(|e| format!("Failed to insert status: {e}"))?;

        enqueue_sync(
            &tx,
            "status",
            &status.id,
            "upsert",
            &serde_json::to_value(&status).unwrap_or_default(),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit create_status: {e}"))?;
        fetch_statuses(conn)
    })
}

pub fn rename_status(
    db: &AppDatabase,
    status_id: &str,
    name: &str,
) -> Result<Vec<StatusDto>, String> {
    if is_pinned_status(status_id) {
        return Err("First status ('New') cannot be renamed".to_string());
    }
    let valid_name = validate_non_empty(name, "Status name")?;
    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start rename_status transaction: {e}"))?;

        let affected = tx
            .execute(
                "UPDATE statuses SET name = ?1, updated_at = ?2 WHERE id = ?3",
                params![&valid_name, &now, status_id],
            )
            .map_err(|e| format!("Failed to rename status: {e}"))?;
        if affected == 0 {
            return Err("Status not found".to_string());
        }

        enqueue_sync(
            &tx,
            "status",
            status_id,
            "upsert",
            &serde_json::json!({ "id": status_id, "name": valid_name }),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit rename_status: {e}"))?;
        fetch_statuses(conn)
    })
}

pub fn update_status_color(
    db: &AppDatabase,
    status_id: &str,
    color: &str,
) -> Result<Vec<StatusDto>, String> {
    let valid_color = validate_color(color)?;
    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let affected = conn
            .execute(
                "UPDATE statuses SET color = ?1, updated_at = ?2 WHERE id = ?3",
                params![&valid_color, &now, status_id],
            )
            .map_err(|e| format!("Failed to update status color: {e}"))?;
        if affected == 0 {
            return Err("Status not found".to_string());
        }
        fetch_statuses(conn)
    })
}

pub fn set_default_status(db: &AppDatabase, status_id: &str) -> Result<Vec<StatusDto>, String> {
    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start set_default_status transaction: {e}"))?;

        let exists: i64 = tx
            .query_row(
                "SELECT COUNT(*) FROM statuses WHERE id = ?1",
                params![status_id],
                |row| row.get(0),
            )
            .map_err(|e| format!("Failed to check status: {e}"))?;
        if exists == 0 {
            return Err("Status not found".to_string());
        }

        tx.execute(
            "UPDATE statuses SET is_default = 0, updated_at = ?1",
            params![&now],
        )
        .map_err(|e| format!("Failed to clear default status: {e}"))?;

        tx.execute(
            "UPDATE statuses SET is_default = 1, updated_at = ?1 WHERE id = ?2",
            params![&now, status_id],
        )
        .map_err(|e| format!("Failed to set default status: {e}"))?;

        tx.commit()
            .map_err(|e| format!("Failed to commit set_default_status: {e}"))?;
        fetch_statuses(conn)
    })
}

pub fn reorder_status(
    db: &AppDatabase,
    status_id: &str,
    direction: &str,
) -> Result<Vec<StatusDto>, String> {
    if direction != "up" && direction != "down" {
        return Err("Direction must be 'up' or 'down'".to_string());
    }

    if is_pinned_status(status_id) {
        return Err("First status ('New') cannot be reordered".to_string());
    }

    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start reorder_status transaction: {e}"))?;

        let mut statuses = fetch_statuses(&tx)?;
        let Some(idx) = statuses.iter().position(|s| s.id == status_id) else {
            return Err("Status not found".to_string());
        };

        let target_idx = if direction == "up" {
            if idx <= 1 {
                return Ok(statuses);
            }
            idx - 1
        } else {
            if idx + 1 >= statuses.len() {
                return Ok(statuses);
            }
            idx + 1
        };

        statuses.swap(idx, target_idx);
        for (order, status) in statuses.iter_mut().enumerate() {
            status.order = order as i64;
            tx.execute(
                "UPDATE statuses SET sort_order = ?1, updated_at = ?2 WHERE id = ?3",
                params![status.order, &now, &status.id],
            )
            .map_err(|e| format!("Failed to update status order: {e}"))?;
        }

        tx.commit()
            .map_err(|e| format!("Failed to commit reorder_status: {e}"))?;
        Ok(statuses)
    })
}

pub fn delete_status(db: &AppDatabase, status_id: &str) -> Result<InitialDataDto, String> {
    if is_pinned_status(status_id) {
        return Err("First status ('New') cannot be deleted".to_string());
    }

    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start delete_status transaction: {e}"))?;

        let statuses = fetch_statuses(&tx)?;
        if statuses.len() <= 1 {
            return Err("At least one status is required".to_string());
        }

        let fallback = statuses
            .iter()
            .find(|s| s.id != status_id && s.is_default)
            .or_else(|| statuses.iter().find(|s| s.id != status_id))
            .ok_or_else(|| "No fallback status found".to_string())?
            .clone();

        tx.execute(
            "UPDATE tasks SET status_id = ?1, updated_at = ?2 WHERE status_id = ?3",
            params![&fallback.id, &now, status_id],
        )
        .map_err(|e| format!("Failed to reassign tasks: {e}"))?;

        let affected = tx
            .execute("DELETE FROM statuses WHERE id = ?1", params![status_id])
            .map_err(|e| format!("Failed to delete status: {e}"))?;
        if affected == 0 {
            return Err("Status not found".to_string());
        }

        let remaining = fetch_statuses(&tx)?;
        let has_default = remaining.iter().any(|s| s.is_default);
        for (idx, status) in remaining.iter().enumerate() {
            let is_default = if has_default {
                status.is_default
            } else {
                idx == 0
            };
            tx.execute(
                "UPDATE statuses SET sort_order = ?1, is_default = ?2, updated_at = ?3 WHERE id = ?4",
                params![idx as i64, if is_default { 1_i64 } else { 0_i64 }, &now, &status.id],
            )
            .map_err(|e| format!("Failed to normalize remaining statuses: {e}"))?;
        }

        enqueue_sync(
            &tx,
            "status",
            status_id,
            "delete",
            &serde_json::json!({ "id": status_id, "fallbackStatusId": fallback.id }),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit delete_status: {e}"))?;

        Ok(InitialDataDto {
            statuses: fetch_statuses(conn)?,
            projects: fetch_projects(conn)?,
            milestones: fetch_milestones(conn)?,
            tasks: fetch_tasks(conn)?,
        })
    })
}

pub fn create_project(
    db: &AppDatabase,
    name: &str,
    color: &str,
    description: Option<String>,
) -> Result<Vec<ProjectDto>, String> {
    let valid_name = validate_non_empty(name, "Project name")?;
    let valid_color = validate_color(color)?;
    let valid_desc = description.unwrap_or_default().trim().to_string();

    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start create_project transaction: {e}"))?;

        let next_order: i64 = tx
            .query_row(
                "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM projects",
                [],
                |row| row.get(0),
            )
            .map_err(|e| format!("Failed to compute project sort order: {e}"))?;

        let project = ProjectDto {
            id: format!("project-{}", Uuid::new_v4()),
            name: valid_name,
            color: valid_color,
            description: valid_desc,
            order: next_order,
        };

        tx.execute(
            "INSERT INTO projects (id, name, color, description, sort_order, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                &project.id,
                &project.name,
                &project.color,
                &project.description,
                project.order,
                &now,
                &now
            ],
        )
        .map_err(|e| format!("Failed to insert project: {e}"))?;

        enqueue_sync(
            &tx,
            "project",
            &project.id,
            "upsert",
            &serde_json::to_value(&project).unwrap_or_default(),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit create_project: {e}"))?;
        fetch_projects(conn)
    })
}

pub fn rename_project(
    db: &AppDatabase,
    project_id: &str,
    name: &str,
) -> Result<Vec<ProjectDto>, String> {
    let valid_name = validate_non_empty(name, "Project name")?;
    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start rename_project transaction: {e}"))?;

        let affected = tx
            .execute(
                "UPDATE projects SET name = ?1, updated_at = ?2 WHERE id = ?3",
                params![&valid_name, &now, project_id],
            )
            .map_err(|e| format!("Failed to rename project: {e}"))?;
        if affected == 0 {
            return Err("Project not found".to_string());
        }

        enqueue_sync(
            &tx,
            "project",
            project_id,
            "upsert",
            &serde_json::json!({ "id": project_id, "name": valid_name }),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit rename_project: {e}"))?;
        fetch_projects(conn)
    })
}

pub fn delete_project(db: &AppDatabase, project_id: &str) -> Result<InitialDataDto, String> {
    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start delete_project transaction: {e}"))?;

        tx.execute(
            "UPDATE milestones SET project_id = NULL, updated_at = ?1 WHERE project_id = ?2",
            params![&now, project_id],
        )
        .map_err(|e| format!("Failed to unassign project from milestones: {e}"))?;

        tx.execute(
            "UPDATE tasks SET project_id = NULL, updated_at = ?1 WHERE project_id = ?2",
            params![&now, project_id],
        )
        .map_err(|e| format!("Failed to unassign project from tasks: {e}"))?;

        let affected = tx
            .execute("DELETE FROM projects WHERE id = ?1", params![project_id])
            .map_err(|e| format!("Failed to delete project: {e}"))?;
        if affected == 0 {
            return Err("Project not found".to_string());
        }

        enqueue_sync(
            &tx,
            "project",
            project_id,
            "delete",
            &serde_json::json!({ "id": project_id }),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit delete_project: {e}"))?;

        Ok(InitialDataDto {
            statuses: fetch_statuses(conn)?,
            projects: fetch_projects(conn)?,
            milestones: fetch_milestones(conn)?,
            tasks: fetch_tasks(conn)?,
        })
    })
}

pub fn create_milestone(
    db: &AppDatabase,
    name: &str,
    color: &str,
    project_id: Option<String>,
    due_date: Option<String>,
) -> Result<Vec<MilestoneDto>, String> {
    let valid_name = validate_non_empty(name, "Milestone name")?;
    let valid_color = validate_color(color)?;
    let valid_project_id = project_id
        .map(|p| p.trim().to_string())
        .filter(|p| !p.is_empty());
    let valid_due_date = due_date
        .map(|d| d.trim().to_string())
        .filter(|d| !d.is_empty());

    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start create_milestone transaction: {e}"))?;

        if let Some(ref pid) = valid_project_id {
            let exists: i64 = tx
                .query_row(
                    "SELECT COUNT(*) FROM projects WHERE id = ?1",
                    params![pid],
                    |row| row.get(0),
                )
                .map_err(|e| format!("Failed to validate project: {e}"))?;
            if exists == 0 {
                return Err("Target project does not exist".to_string());
            }
        }

        let next_order: i64 = tx
            .query_row(
                "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM milestones",
                [],
                |row| row.get(0),
            )
            .map_err(|e| format!("Failed to compute milestone sort order: {e}"))?;

        let milestone = MilestoneDto {
            id: format!("milestone-{}", Uuid::new_v4()),
            name: valid_name,
            color: valid_color,
            project_id: valid_project_id,
            due_date: valid_due_date,
            order: next_order,
        };

        tx.execute(
            "INSERT INTO milestones (id, name, color, project_id, due_date, sort_order, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                &milestone.id,
                &milestone.name,
                &milestone.color,
                &milestone.project_id,
                &milestone.due_date,
                milestone.order,
                &now,
                &now
            ],
        )
        .map_err(|e| format!("Failed to insert milestone: {e}"))?;

        enqueue_sync(
            &tx,
            "milestone",
            &milestone.id,
            "upsert",
            &serde_json::to_value(&milestone).unwrap_or_default(),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit create_milestone: {e}"))?;
        fetch_milestones(conn)
    })
}

pub fn rename_milestone(
    db: &AppDatabase,
    milestone_id: &str,
    name: &str,
) -> Result<Vec<MilestoneDto>, String> {
    let valid_name = validate_non_empty(name, "Milestone name")?;
    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start rename_milestone transaction: {e}"))?;

        let affected = tx
            .execute(
                "UPDATE milestones SET name = ?1, updated_at = ?2 WHERE id = ?3",
                params![&valid_name, &now, milestone_id],
            )
            .map_err(|e| format!("Failed to rename milestone: {e}"))?;
        if affected == 0 {
            return Err("Milestone not found".to_string());
        }

        enqueue_sync(
            &tx,
            "milestone",
            milestone_id,
            "upsert",
            &serde_json::json!({ "id": milestone_id, "name": valid_name }),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit rename_milestone: {e}"))?;
        fetch_milestones(conn)
    })
}

pub fn delete_milestone(db: &AppDatabase, milestone_id: &str) -> Result<InitialDataDto, String> {
    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start delete_milestone transaction: {e}"))?;

        tx.execute(
            "UPDATE tasks SET milestone_id = NULL, updated_at = ?1 WHERE milestone_id = ?2",
            params![&now, milestone_id],
        )
        .map_err(|e| format!("Failed to unassign milestone from tasks: {e}"))?;

        let affected = tx
            .execute("DELETE FROM milestones WHERE id = ?1", params![milestone_id])
            .map_err(|e| format!("Failed to delete milestone: {e}"))?;
        if affected == 0 {
            return Err("Milestone not found".to_string());
        }

        enqueue_sync(
            &tx,
            "milestone",
            milestone_id,
            "delete",
            &serde_json::json!({ "id": milestone_id }),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit delete_milestone: {e}"))?;

        Ok(InitialDataDto {
            statuses: fetch_statuses(conn)?,
            projects: fetch_projects(conn)?,
            milestones: fetch_milestones(conn)?,
            tasks: fetch_tasks(conn)?,
        })
    })
}

pub fn get_task_subtasks(db: &AppDatabase, task_id: &str) -> Result<Vec<SubtaskDto>, String> {
    db.with_conn(|conn| {
        let _ = fetch_task_by_id(conn, task_id)?;
        let mut stmt = conn
            .prepare(
                "SELECT id, task_id, title, is_completed, sort_order
                 FROM task_subtasks
                 WHERE task_id = ?1
                 ORDER BY sort_order ASC, created_at ASC",
            )
            .map_err(|e| format!("Failed to prepare subtask query: {e}"))?;

        let rows = stmt
            .query_map(params![task_id], |row| {
                Ok(SubtaskDto {
                    id: row.get(0)?,
                    task_id: row.get(1)?,
                    title: row.get(2)?,
                    is_completed: row.get::<_, i64>(3)? != 0,
                    order: row.get(4)?,
                })
            })
            .map_err(|e| format!("Failed to query subtasks: {e}"))?;

        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("Failed to read subtask row: {e}"))
    })
}

pub fn create_subtask(
    db: &AppDatabase,
    task_id: &str,
    title: &str,
) -> Result<SubtaskDto, String> {
    let valid_title = validate_non_empty(title, "Subtask title")?;

    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start create_subtask transaction: {e}"))?;

        let _ = fetch_task_by_id(&tx, task_id)?;

        let next_order: i64 = tx
            .query_row(
                "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM task_subtasks WHERE task_id = ?1",
                params![task_id],
                |row| row.get(0),
            )
            .map_err(|e| format!("Failed to compute subtask sort order: {e}"))?;

        let subtask = SubtaskDto {
            id: format!("subtask-{}", Uuid::new_v4()),
            task_id: task_id.to_string(),
            title: valid_title,
            is_completed: false,
            order: next_order,
        };

        tx.execute(
            "INSERT INTO task_subtasks (id, task_id, title, is_completed, sort_order, created_at, updated_at)
             VALUES (?1, ?2, ?3, 0, ?4, ?5, ?6)",
            params![
                &subtask.id,
                &subtask.task_id,
                &subtask.title,
                subtask.order,
                &now,
                &now
            ],
        )
        .map_err(|e| format!("Failed to insert subtask: {e}"))?;

        enqueue_sync(
            &tx,
            "task_subtask",
            &subtask.id,
            "upsert",
            &serde_json::to_value(&subtask).unwrap_or_default(),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit create_subtask: {e}"))?;
        Ok(subtask)
    })
}

pub fn toggle_subtask(db: &AppDatabase, subtask_id: &str) -> Result<SubtaskDto, String> {
    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start toggle_subtask transaction: {e}"))?;

        let existing: SubtaskDto = tx
            .query_row(
                "SELECT id, task_id, title, is_completed, sort_order
                 FROM task_subtasks WHERE id = ?1",
                params![subtask_id],
                |row| {
                    Ok(SubtaskDto {
                        id: row.get(0)?,
                        task_id: row.get(1)?,
                        title: row.get(2)?,
                        is_completed: row.get::<_, i64>(3)? != 0,
                        order: row.get(4)?,
                    })
                },
            )
            .optional()
            .map_err(|e| format!("Failed to load subtask: {e}"))?
            .ok_or_else(|| "Subtask not found".to_string())?;

        let next_completed = !existing.is_completed;
        tx.execute(
            "UPDATE task_subtasks SET is_completed = ?1, updated_at = ?2 WHERE id = ?3",
            params![if next_completed { 1_i64 } else { 0_i64 }, &now, subtask_id],
        )
        .map_err(|e| format!("Failed to toggle subtask: {e}"))?;

        let updated = SubtaskDto {
            is_completed: next_completed,
            ..existing
        };

        enqueue_sync(
            &tx,
            "task_subtask",
            &updated.id,
            "upsert",
            &serde_json::to_value(&updated).unwrap_or_default(),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit toggle_subtask: {e}"))?;
        Ok(updated)
    })
}

pub fn rename_subtask(
    db: &AppDatabase,
    subtask_id: &str,
    title: &str,
) -> Result<SubtaskDto, String> {
    let valid_title = validate_non_empty(title, "Subtask title")?;

    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start rename_subtask transaction: {e}"))?;

        let existing: SubtaskDto = tx
            .query_row(
                "SELECT id, task_id, title, is_completed, sort_order
                 FROM task_subtasks WHERE id = ?1",
                params![subtask_id],
                |row| {
                    Ok(SubtaskDto {
                        id: row.get(0)?,
                        task_id: row.get(1)?,
                        title: row.get(2)?,
                        is_completed: row.get::<_, i64>(3)? != 0,
                        order: row.get(4)?,
                    })
                },
            )
            .optional()
            .map_err(|e| format!("Failed to load subtask: {e}"))?
            .ok_or_else(|| "Subtask not found".to_string())?;

        tx.execute(
            "UPDATE task_subtasks SET title = ?1, updated_at = ?2 WHERE id = ?3",
            params![&valid_title, &now, subtask_id],
        )
        .map_err(|e| format!("Failed to rename subtask: {e}"))?;

        let updated = SubtaskDto {
            title: valid_title,
            ..existing
        };

        enqueue_sync(
            &tx,
            "task_subtask",
            &updated.id,
            "upsert",
            &serde_json::to_value(&updated).unwrap_or_default(),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit rename_subtask: {e}"))?;
        Ok(updated)
    })
}

pub fn delete_subtask(db: &AppDatabase, subtask_id: &str) -> Result<(), String> {
    db.with_conn(|conn| {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start delete_subtask transaction: {e}"))?;

        let affected = tx
            .execute(
                "DELETE FROM task_subtasks WHERE id = ?1",
                params![subtask_id],
            )
            .map_err(|e| format!("Failed to delete subtask: {e}"))?;
        if affected == 0 {
            return Err("Subtask not found".to_string());
        }

        enqueue_sync(
            &tx,
            "task_subtask",
            subtask_id,
            "delete",
            &serde_json::json!({ "id": subtask_id }),
            &now,
        )?;

        tx.commit()
            .map_err(|e| format!("Failed to commit delete_subtask: {e}"))?;
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn task_crud_and_deadlines_work() {
        let db = AppDatabase::open_in_memory().unwrap();

        let created = create_task(
            &db,
            CreateTaskInput {
                title: "  Write Milestone 3 tests  ".to_string(),
                description: Some("SQLite persistence".to_string()),
                status_id: None,
                due_date: Some("2026-12-20".to_string()),
            },
        )
        .unwrap();

        assert_eq!(created.title, "Write Milestone 3 tests");
        assert_eq!(created.status_id, "status-todo");
        assert_eq!(created.due_date.as_deref(), Some("2026-12-20"));

        let updated = update_task(
            &db,
            &created.id,
            UpdateTaskInput {
                title: Some("Updated task title".to_string()),
                description: None,
                status_id: None,
                project_id: None,
                milestone_id: None,
                due_date: Some(None),
            },
        )
        .unwrap();
        assert_eq!(updated.title, "Updated task title");
        assert_eq!(updated.due_date, None);

        delete_task(&db, &created.id).unwrap();
        let data = load_initial_data(&db).unwrap();
        assert!(data.tasks.is_empty());
    }

    #[test]
    fn status_changes_and_reopen_preserve_history() {
        let db = AppDatabase::open_in_memory().unwrap();

        let task = create_task(
            &db,
            CreateTaskInput {
                title: "Track history".to_string(),
                description: None,
                status_id: None,
                due_date: None,
            },
        )
        .unwrap();

        let moved = move_task_to_status(&db, &task.id, "status-in-progress", Some(15)).unwrap();
        assert_eq!(moved.status_id, "status-in-progress");

        let completed = toggle_complete_task(&db, &task.id).unwrap();
        assert!(completed.completed_at.is_some());

        let reopened = toggle_complete_task(&db, &task.id).unwrap();
        assert!(reopened.completed_at.is_none());
        assert_eq!(reopened.status_id, "status-in-progress");

        let history_count: i64 = db
            .with_conn(|conn| {
                conn.query_row(
                    "SELECT COUNT(*) FROM task_status_histories WHERE task_id = ?1",
                    params![&task.id],
                    |row| row.get(0),
                )
                .map_err(|e| e.to_string())
            })
            .unwrap();
        assert_eq!(history_count, 2);
    }

    #[test]
    fn custom_status_delete_reassigns_tasks_safely() {
        let db = AppDatabase::open_in_memory().unwrap();

        let statuses = create_status(&db, "Blocked", "#ef4444").unwrap();
        let custom = statuses.iter().find(|s| s.name == "Blocked").unwrap().clone();
        let task = create_task(
            &db,
            CreateTaskInput {
                title: "Blocked task".to_string(),
                description: None,
                status_id: Some(custom.id.clone()),
                due_date: None,
            },
        )
        .unwrap();
        assert_eq!(task.status_id, custom.id);

        let after_delete = delete_status(&db, &custom.id).unwrap();
        assert!(!after_delete.statuses.iter().any(|s| s.id == custom.id));
        assert_eq!(after_delete.tasks[0].status_id, "status-todo");
    }

    #[test]
    fn pinned_new_status_is_protected_and_stays_first() {
        let db = AppDatabase::open_in_memory().unwrap();

        let initial = load_initial_data(&db).unwrap();
        assert_eq!(initial.statuses.first().unwrap().id, "status-todo");
        assert_eq!(initial.statuses.first().unwrap().name, "New");

        // Creating a custom status appends it after New
        let after_create = create_status(&db, "QA", "#8b5cf6").unwrap();
        assert_eq!(after_create.first().unwrap().name, "New");
        assert_eq!(after_create.last().unwrap().name, "QA");

        // Pinned New status cannot be deleted, renamed, or reordered
        assert!(delete_status(&db, "status-todo").is_err());
        assert!(rename_status(&db, "status-todo", "Changed").is_err());
        assert!(reorder_status(&db, "status-todo", "down").is_err());

        // Other statuses cannot move above New (index 0)
        let second_id = after_create[1].id.clone();
        let after_up = reorder_status(&db, &second_id, "up").unwrap();
        assert_eq!(after_up.first().unwrap().id, "status-todo");
        assert_eq!(after_up[1].id, second_id);
    }

    #[test]
    fn empty_task_title_is_rejected() {
        let db = AppDatabase::open_in_memory().unwrap();
        let result = create_task(
            &db,
            CreateTaskInput {
                title: "   ".to_string(),
                description: None,
                status_id: None,
                due_date: None,
            },
        );
        assert!(result.is_err());
    }

    #[test]
    fn time_tracking_accumulates_per_status_and_manual_entries() {
        let db = AppDatabase::open_in_memory().unwrap();
        let task = create_task(
            &db,
            CreateTaskInput {
                title: "Time tracked task".to_string(),
                description: None,
                status_id: Some("status-todo".to_string()),
                due_date: None,
            },
        )
        .unwrap();

        let moved1 = move_task_to_status(&db, &task.id, "status-in-progress", Some(25)).unwrap();
        assert_eq!(moved1.total_minutes, 25);

        let moved2 = move_task_to_status(&db, &task.id, "status-review", Some(40)).unwrap();
        assert_eq!(moved2.total_minutes, 65);

        // Return to in-progress with 10m spent in review, then add manual 15m in todo
        let moved3 = move_task_to_status(&db, &task.id, "status-in-progress", Some(10)).unwrap();
        assert_eq!(moved3.total_minutes, 75);

        let summary = add_manual_time_entry(&db, &task.id, "status-todo", 15, None).unwrap();
        assert_eq!(summary.total_minutes, 90);
        assert_eq!(
            summary.by_status,
            vec![
                StatusTimeSummaryDto {
                    status_id: "status-todo".to_string(),
                    minutes: 40,
                },
                StatusTimeSummaryDto {
                    status_id: "status-in-progress".to_string(),
                    minutes: 40,
                },
                StatusTimeSummaryDto {
                    status_id: "status-review".to_string(),
                    minutes: 10,
                },
            ]
        );
        // Initial creation + 3 transitions + 1 manual entry = 5 history entries
        assert_eq!(summary.history.len(), 5);

        // Past date manual time entry preserves the chosen date
        let past_summary = add_manual_time_entry(
            &db,
            &task.id,
            "status-todo",
            20,
            Some("2026-12-01".to_string()),
        )
        .unwrap();
        assert_eq!(past_summary.total_minutes, 110);
        assert!(past_summary
            .history
            .iter()
            .any(|h| h.changed_at.starts_with("2026-12-01")));

        // Reject non-positive manual time entry and negative move time
        assert!(add_manual_time_entry(&db, &task.id, "status-todo", 0, None).is_err());
        assert!(add_manual_time_entry(&db, &task.id, "status-todo", -5, None).is_err());
        assert!(add_manual_time_entry(
            &db,
            &task.id,
            "status-todo",
            10,
            Some("bad-date".to_string())
        )
        .is_err());
        assert!(move_task_to_status(&db, &task.id, "status-review", Some(-1)).is_err());
    }

    #[test]
    fn restore_completed_task_to_specific_status_preserves_history() {
        let db = AppDatabase::open_in_memory().unwrap();
        let task = create_task(
            &db,
            CreateTaskInput {
                title: "Restorable task".to_string(),
                description: Some("Completed then restored".to_string()),
                status_id: Some("status-todo".to_string()),
                due_date: None,
            },
        )
        .unwrap();

        move_task_to_status(&db, &task.id, "status-in-progress", Some(30)).unwrap();
        let completed = toggle_complete_task(&db, &task.id).unwrap();
        assert!(completed.completed_at.is_some());

        let restored = restore_task(&db, &task.id, Some("status-review".to_string())).unwrap();
        assert!(restored.completed_at.is_none());
        assert_eq!(restored.status_id, "status-review");
        assert_eq!(restored.total_minutes, 30);

        let history = get_task_history(&db, &task.id).unwrap();
        assert_eq!(history.total_minutes, 30);
        // Created + todo->in_progress + in_progress->review = 3 entries
        assert_eq!(history.history.len(), 3);
        assert_eq!(
            history.history[0].from_status_id.as_deref(),
            Some("status-in-progress")
        );
        assert_eq!(
            history.history[0].to_status_id.as_deref(),
            Some("status-review")
        );
    }

    #[test]
    fn subtasks_and_milestones_work_without_affecting_quick_create() {
        let db = AppDatabase::open_in_memory().unwrap();

        // Quick create works with no milestone
        let task = create_task(
            &db,
            CreateTaskInput {
                title: "Main task".to_string(),
                description: None,
                status_id: None,
                due_date: None,
            },
        )
        .unwrap();
        assert_eq!(task.milestone_id, None);
        assert_eq!(task.subtask_total, 0);

        // Create milestone and optionally assign to task
        let milestones = create_milestone(&db, "v1.0 Release", "#6366f1", None, None).unwrap();
        assert_eq!(milestones.len(), 1);
        let m_id = milestones[0].id.clone();

        let updated = update_task(
            &db,
            &task.id,
            UpdateTaskInput {
                title: None,
                description: None,
                status_id: None,
                project_id: None,
                milestone_id: Some(Some(m_id.clone())),
                due_date: None,
            },
        )
        .unwrap();
        assert_eq!(updated.milestone_id.as_deref(), Some(m_id.as_str()));

        // Create, toggle, and delete subtasks
        let s1 = create_subtask(&db, &task.id, "Subtask 1").unwrap();
        let s2 = create_subtask(&db, &task.id, "Subtask 2").unwrap();
        let toggled = toggle_subtask(&db, &s1.id).unwrap();
        assert!(toggled.is_completed);

        let renamed = rename_subtask(&db, &s1.id, "Subtask 1 Edited").unwrap();
        assert_eq!(renamed.title, "Subtask 1 Edited");

        let loaded = load_initial_data(&db).unwrap();
        let loaded_task = loaded.tasks.iter().find(|t| t.id == task.id).unwrap();
        assert_eq!(loaded_task.subtask_total, 2);
        assert_eq!(loaded_task.subtask_completed, 1);

        delete_subtask(&db, &s2.id).unwrap();
        let subtasks = get_task_subtasks(&db, &task.id).unwrap();
        assert_eq!(subtasks.len(), 1);

        // Deleting milestone unassigns task cleanly without deleting task
        let after_del = delete_milestone(&db, &m_id).unwrap();
        assert!(after_del.milestones.is_empty());
        assert_eq!(after_del.tasks[0].milestone_id, None);
    }

    #[test]
    fn projects_milestones_tasks_hierarchy_is_optional_and_safe_to_delete() {
        let db = AppDatabase::open_in_memory().unwrap();

        let projects = create_project(&db, "Desktop App", "#6366f1", None).unwrap();
        assert_eq!(projects.len(), 1);
        let p_id = projects[0].id.clone();

        let milestones =
            create_milestone(&db, "Beta", "#10b981", Some(p_id.clone()), None).unwrap();
        assert_eq!(milestones[0].project_id.as_deref(), Some(p_id.as_str()));

        let task = create_task(
            &db,
            CreateTaskInput {
                title: "Ship beta".to_string(),
                description: None,
                status_id: None,
                due_date: None,
            },
        )
        .unwrap();

        let updated = update_task(
            &db,
            &task.id,
            UpdateTaskInput {
                title: None,
                description: None,
                status_id: None,
                project_id: Some(Some(p_id.clone())),
                milestone_id: Some(Some(milestones[0].id.clone())),
                due_date: None,
            },
        )
        .unwrap();
        assert_eq!(updated.project_id.as_deref(), Some(p_id.as_str()));

        let after_del = delete_project(&db, &p_id).unwrap();
        assert!(after_del.projects.is_empty());
        assert_eq!(after_del.milestones[0].project_id, None);
        assert_eq!(after_del.tasks[0].project_id, None);
    }
}
