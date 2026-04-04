// Photo Swipe Reviewer - Swipe Repository
// CRUD operations for the swipe_records table
import { getDatabase } from './database';
import type { SwipeAction, SwipeRecord } from '../types';

interface SwipeRecordRow {
  id: string;
  photo_id: string;
  action: string;
  timestamp: number;
  session_id: string;
}

function rowToSwipeRecord(row: SwipeRecordRow): SwipeRecord {
  return {
    id: row.id,
    photoId: row.photo_id,
    action: row.action as SwipeAction,
    timestamp: new Date(row.timestamp),
    sessionId: row.session_id,
  };
}

/**
 * Insert a swipe record into the swipe_records table.
 */
export async function saveSwipeAction(record: SwipeRecord): Promise<void> {
  const db = getDatabase();
  await db.runAsync(
    'INSERT INTO swipe_records (id, photo_id, action, timestamp, session_id) VALUES (?, ?, ?, ?, ?)',
    [record.id, record.photoId, record.action, record.timestamp.getTime(), record.sessionId],
  );
}

/**
 * Get all swipe records for a given session, ordered by timestamp ascending.
 */
export async function getSwipeHistory(sessionId: string): Promise<SwipeRecord[]> {
  const db = getDatabase();
  const rows = await db.getAllAsync<SwipeRecordRow>(
    'SELECT id, photo_id, action, timestamp, session_id FROM swipe_records WHERE session_id = ? ORDER BY timestamp ASC',
    [sessionId],
  );
  return rows.map(rowToSwipeRecord);
}

/**
 * Get the swipe record for a specific photo, or null if none exists.
 */
export async function getSwipeByPhotoId(photoId: string): Promise<SwipeRecord | null> {
  const db = getDatabase();
  const row = await db.getFirstAsync<SwipeRecordRow>(
    'SELECT id, photo_id, action, timestamp, session_id FROM swipe_records WHERE photo_id = ?',
    [photoId],
  );
  return row ? rowToSwipeRecord(row) : null;
}

/**
 * Delete a swipe record by id (used for undo support).
 */
export async function deleteSwipeRecord(id: string): Promise<void> {
  const db = getDatabase();
  await db.runAsync('DELETE FROM swipe_records WHERE id = ?', [id]);
}

/**
 * Delete all swipe records for a given photo (used for restore from trash).
 */
export async function deleteSwipeRecordByPhotoId(photoId: string): Promise<void> {
  const db = getDatabase();
  await db.runAsync('DELETE FROM swipe_records WHERE photo_id = ?', [photoId]);
}
