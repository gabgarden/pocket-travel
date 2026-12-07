import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openSqliteDatabase(dbPath: string): DatabaseSync {
  const dir = path.dirname(dbPath);
  if (dir && dir !== '.' && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      invite_code TEXT NOT NULL UNIQUE,
      admin_user_id TEXT,
      name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      total_budget_cents INTEGER NOT NULL,
      version INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS participants (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      user_id TEXT,
      username TEXT,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      personal_budget_cents INTEGER NOT NULL DEFAULT 0,
      pin_hash TEXT
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      category TEXT NOT NULL,
      date TEXT NOT NULL,
      paid_by_participant_id TEXT NOT NULL,
      created_by_participant_id TEXT NOT NULL,
      splits_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS settlements (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      from_participant_id TEXT NOT NULL,
      to_participant_id TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      date TEXT NOT NULL,
      related_expense_id TEXT,
      note TEXT NOT NULL DEFAULT '',
      created_by_participant_id TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );
  `);

  // Safe idempotent column migrations for existing Coolify SQLite volumes
  ensureColumn(db, 'trips', 'admin_user_id', 'TEXT');
  ensureColumn(db, 'participants', 'user_id', 'TEXT');
  ensureColumn(db, 'participants', 'username', 'TEXT');
  ensureColumn(db, 'participants', 'role', "TEXT NOT NULL DEFAULT 'member'");
  ensureColumn(db, 'expenses', 'status', "TEXT NOT NULL DEFAULT 'completed'");

  return db;
}

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
