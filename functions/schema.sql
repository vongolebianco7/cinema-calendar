CREATE TABLE IF NOT EXISTS record_backup (
 id TEXT PRIMARY KEY,
 rev INTEGER NOT NULL,
 items INTEGER NOT NULL,
 created_day INTEGER NOT NULL,
 updated_day INTEGER NOT NULL,
 data BLOB NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS record_backup_created ON record_backup(created_day);
CREATE INDEX IF NOT EXISTS record_backup_updated ON record_backup(updated_day);
