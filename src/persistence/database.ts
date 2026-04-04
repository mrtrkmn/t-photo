// Photo Swipe Reviewer - SQLite Database Initialization
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

const DATABASE_NAME = 'photo_swipe_reviewer.db';

let db: SQLiteDatabase | null = null;

/**
 * Returns the current database instance.
 * Throws if initDatabase() has not been called yet.
 */
export function getDatabase(): SQLiteDatabase {
  if (!db) {
    throw new Error(
      'Database not initialized. Call initDatabase() before accessing the database.'
    );
  }
  return db;
}

/**
 * Opens (or creates) the SQLite database and runs schema creation.
 * Safe to call multiple times — uses IF NOT EXISTS for all tables and indexes.
 */
export async function initDatabase(): Promise<SQLiteDatabase> {
  if (db) {
    return db;
  }

  db = await openDatabaseAsync(DATABASE_NAME);

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS swipe_records (
      id TEXT PRIMARY KEY,
      photo_id TEXT NOT NULL,
      action TEXT NOT NULL CHECK(action IN ('kept', 'trashed')),
      timestamp INTEGER NOT NULL,
      session_id TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS summaries (
      photo_id TEXT PRIMARY KEY,
      summary TEXT NOT NULL,
      labels TEXT NOT NULL,
      face_count INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL CHECK(source IN ('ml', 'metadata_only')),
      generated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      started_at INTEGER NOT NULL,
      completed_at INTEGER,
      current_photo_index INTEGER NOT NULL DEFAULT 0,
      total_photos INTEGER NOT NULL DEFAULT 0,
      kept_count INTEGER NOT NULL DEFAULT 0,
      trashed_count INTEGER NOT NULL DEFAULT 0,
      sort_order TEXT NOT NULL DEFAULT 'newest_first'
    );

    CREATE TABLE IF NOT EXISTS trash (
      photo_id TEXT PRIMARY KEY,
      trashed_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_swipe_session ON swipe_records(session_id);
    CREATE INDEX IF NOT EXISTS idx_swipe_photo ON swipe_records(photo_id);
    CREATE INDEX IF NOT EXISTS idx_trash_expires ON trash(expires_at);
  `);

  return db;
}

/**
 * Closes the database connection and resets the singleton.
 * Useful for testing or cleanup.
 */
export async function closeDatabase(): Promise<void> {
  if (db) {
    await db.closeAsync();
    db = null;
  }
}
