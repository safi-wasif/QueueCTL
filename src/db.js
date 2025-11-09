import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';

const dbPath = path.join(process.cwd(), 'queuectl.db');
let db;

export function getDb() {
  if (!db) {
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
  }
  return db;
}

export function migrate() {
  const d = getDb();
  d.exec(`
  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    command TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    max_retries INTEGER NOT NULL DEFAULT 3,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    next_run_at TEXT NOT NULL,
    last_error TEXT,
    locked_by TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_jobs_state_time ON jobs(state,next_run_at);
  CREATE TABLE IF NOT EXISTS config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS runtime (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `);
  const hasBase = d.prepare('SELECT value FROM config WHERE key=?').get('backoff_base');
  if (!hasBase) {
    d.prepare('INSERT OR REPLACE INTO config(key,value) VALUES (?,?)').run('backoff_base', '2');
    d.prepare('INSERT OR REPLACE INTO config(key,value) VALUES (?,?)').run('max_retries', '3');
    d.prepare('INSERT OR REPLACE INTO runtime(key,value) VALUES (?,?)').run('stop_all', 'false');
  }
}
