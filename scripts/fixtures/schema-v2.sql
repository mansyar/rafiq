-- Schema version 2, verbatim from tag v1.2.0 (src-tauri/src/storage/db.rs):
-- MIGRATION_001 (meta + settings) and MIGRATION_002 (prayer_log).
-- Deliberately the pre-v3 shape: there is no `recitation` table.

CREATE TABLE meta (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    schema_version INTEGER NOT NULL
);

CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE prayer_log (
    id INTEGER PRIMARY KEY,
    log_date TEXT NOT NULL,
    prayer TEXT NOT NULL,
    logged_at TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('on_time', 'qada')),
    UNIQUE (log_date, prayer)
);
