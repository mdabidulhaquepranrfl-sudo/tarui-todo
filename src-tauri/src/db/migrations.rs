use chrono::Utc;
use rusqlite::{params, Connection};
use uuid::Uuid;

struct Migration {
    version: i64,
    name: &'static str,
    sql: &'static str,
}

const MIGRATIONS: &[Migration] = &[
    Migration {
        version: 1,
        name: "001_initial_schema",
        sql: include_str!("migrations/001_initial_schema.sql"),
    },
    Migration {
        version: 2,
        name: "002_subtasks_and_milestones",
        sql: include_str!("migrations/002_subtasks_and_milestones.sql"),
    },
    Migration {
        version: 3,
        name: "003_projects_and_hierarchy",
        sql: include_str!("migrations/003_projects_and_hierarchy.sql"),
    },
];

pub fn run_migrations(conn: &mut Connection) -> Result<(), String> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            applied_at TEXT NOT NULL
        );",
    )
    .map_err(|e| format!("Failed to create schema_migrations table: {e}"))?;

    for migration in MIGRATIONS {
        let already_applied: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM schema_migrations WHERE version = ?1",
                params![migration.version],
                |row| row.get(0),
            )
            .map_err(|e| format!("Failed to check migration {}: {e}", migration.name))?;

        if already_applied > 0 {
            continue;
        }

        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start migration transaction: {e}"))?;

        tx.execute_batch(migration.sql)
            .map_err(|e| format!("Failed to execute migration {}: {e}", migration.name))?;

        tx.execute(
            "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?1, ?2, ?3)",
            params![migration.version, migration.name, Utc::now().to_rfc3339()],
        )
        .map_err(|e| format!("Failed to record migration {}: {e}", migration.name))?;

        tx.commit()
            .map_err(|e| format!("Failed to commit migration {}: {e}", migration.name))?;
    }

    seed_defaults(conn)?;
    ensure_pinned_statuses(conn)?;
    Ok(())
}

fn seed_defaults(conn: &mut Connection) -> Result<(), String> {
    let now = Utc::now().to_rfc3339();

    let status_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM statuses", [], |row| row.get(0))
        .map_err(|e| format!("Failed to count statuses: {e}"))?;

    if status_count == 0 {
        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start seed transaction: {e}"))?;

        let defaults = [
            ("status-todo", "New", "#64748b", 0_i64, 1_i64),
            ("status-in-progress", "In Progress", "#3b82f6", 1_i64, 0_i64),
            ("status-review", "In Review", "#f59e0b", 2_i64, 0_i64),
        ];

        for (id, name, color, order, is_default) in defaults {
            tx.execute(
                "INSERT INTO statuses (id, name, color, sort_order, is_default, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![id, name, color, order, is_default, &now, &now],
            )
            .map_err(|e| format!("Failed to seed default status {name}: {e}"))?;
        }

        tx.commit()
            .map_err(|e| format!("Failed to commit default statuses: {e}"))?;
    }

    let has_device_id: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sync_metadata WHERE key = 'device_id'",
            [],
            |row| row.get(0),
        )
        .map_err(|e| format!("Failed to check device_id: {e}"))?;

    if has_device_id == 0 {
        let device_id = Uuid::new_v4().to_string();
        let device_name = std::env::var("COMPUTERNAME").unwrap_or_else(|_| "Desktop".to_string());

        let tx = conn
            .transaction()
            .map_err(|e| format!("Failed to start device seed transaction: {e}"))?;

        tx.execute(
            "INSERT INTO devices (id, name, last_seen_at) VALUES (?1, ?2, ?3)",
            params![&device_id, &device_name, &now],
        )
        .map_err(|e| format!("Failed to insert device: {e}"))?;

        tx.execute(
            "INSERT INTO sync_metadata (key, value, updated_at) VALUES ('device_id', ?1, ?2)",
            params![&device_id, &now],
        )
        .map_err(|e| format!("Failed to store device_id metadata: {e}"))?;

        tx.commit()
            .map_err(|e| format!("Failed to commit device seed: {e}"))?;
    }

    Ok(())
}

fn ensure_pinned_statuses(conn: &mut Connection) -> Result<(), String> {
    let now = Utc::now().to_rfc3339();
    let tx = conn
        .transaction()
        .map_err(|e| format!("Failed to start pinned statuses transaction: {e}"))?;

    let has_new: i64 = tx
        .query_row(
            "SELECT COUNT(*) FROM statuses WHERE id = 'status-todo'",
            [],
            |row| row.get(0),
        )
        .map_err(|e| format!("Failed to check New status: {e}"))?;

    if has_new == 0 {
        tx.execute(
            "INSERT INTO statuses (id, name, color, sort_order, is_default, created_at, updated_at)
             VALUES ('status-todo', 'New', '#64748b', 0, 0, ?1, ?1)",
            params![&now],
        )
        .map_err(|e| format!("Failed to insert New status: {e}"))?;
    } else {
        tx.execute(
            "UPDATE statuses SET name = 'New', updated_at = ?1 WHERE id = 'status-todo' AND name != 'New'",
            params![&now],
        )
        .map_err(|e| format!("Failed to normalize New status name: {e}"))?;
    }

    // Remove previously seeded 'status-completed' if present, reassigning any tasks to 'status-todo'
    tx.execute(
        "UPDATE tasks SET status_id = 'status-todo', updated_at = ?1 WHERE status_id = 'status-completed'",
        params![&now],
    )
    .map_err(|e| format!("Failed to reassign tasks from status-completed: {e}"))?;

    tx.execute("DELETE FROM statuses WHERE id = 'status-completed'", [])
        .map_err(|e| format!("Failed to remove status-completed: {e}"))?;

    // Normalize sort_order: 'status-todo' = 0, other statuses = 1..N
    let mut other_ids: Vec<String> = Vec::new();
    {
        let mut stmt = tx
            .prepare(
                "SELECT id FROM statuses
                 WHERE id != 'status-todo'
                 ORDER BY sort_order ASC, created_at ASC",
            )
            .map_err(|e| format!("Failed to query other statuses: {e}"))?;
        let rows = stmt
            .query_map([], |row| row.get(0))
            .map_err(|e| format!("Failed to read status id: {e}"))?;
        for row in rows {
            other_ids.push(row.map_err(|e| format!("Failed to read row: {e}"))?);
        }
    }

    tx.execute(
        "UPDATE statuses SET sort_order = 0 WHERE id = 'status-todo'",
        [],
    )
    .map_err(|e| format!("Failed to pin New status order: {e}"))?;

    for (idx, id) in other_ids.iter().enumerate() {
        tx.execute(
            "UPDATE statuses SET sort_order = ?1 WHERE id = ?2",
            params![(idx + 1) as i64, id],
        )
        .map_err(|e| format!("Failed to update status order: {e}"))?;
    }

    tx.commit()
        .map_err(|e| format!("Failed to commit pinned statuses: {e}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrations_are_idempotent_and_seed_defaults() {
        let mut conn = Connection::open_in_memory().expect("open in-memory db");
        conn.execute_batch("PRAGMA foreign_keys = ON;").unwrap();

        run_migrations(&mut conn).expect("first migration run");
        run_migrations(&mut conn).expect("second migration run should be idempotent");

        let status_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM statuses", [], |row| row.get(0))
            .unwrap();
        assert_eq!(status_count, 3);

        let default_count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM statuses WHERE is_default = 1",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(default_count, 1);

        let device_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM devices", [], |row| row.get(0))
            .unwrap();
        assert_eq!(device_count, 1);
    }
}
