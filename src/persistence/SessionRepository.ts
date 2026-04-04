// Photo Swipe Reviewer - Session Repository
// CRUD operations for the sessions table
import { getDatabase } from './database';
import type { ReviewSession, SortOrder } from '../types';

interface SessionRow {
  id: string;
  started_at: number;
  completed_at: number | null;
  current_photo_index: number;
  total_photos: number;
  kept_count: number;
  trashed_count: number;
  sort_order: string;
}

function rowToSession(row: SessionRow): ReviewSession {
  return {
    id: row.id,
    startedAt: new Date(row.started_at),
    completedAt: row.completed_at ? new Date(row.completed_at) : null,
    currentPhotoIndex: row.current_photo_index,
    totalPhotos: row.total_photos,
    keptCount: row.kept_count,
    trashedCount: row.trashed_count,
    sortOrder: row.sort_order as SortOrder,
  };
}

/**
 * Insert a new review session into the sessions table.
 */
export async function createSession(session: ReviewSession): Promise<void> {
  const db = getDatabase();
  await db.runAsync(
    'INSERT INTO sessions (id, started_at, completed_at, current_photo_index, total_photos, kept_count, trashed_count, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [
      session.id,
      session.startedAt.getTime(),
      session.completedAt ? session.completedAt.getTime() : null,
      session.currentPhotoIndex,
      session.totalPhotos,
      session.keptCount,
      session.trashedCount,
      session.sortOrder,
    ],
  );
}

/**
 * Update session state (currentPhotoIndex, keptCount, trashedCount) after each swipe.
 */
export async function saveSessionState(session: ReviewSession): Promise<void> {
  const db = getDatabase();
  await db.runAsync(
    'UPDATE sessions SET current_photo_index = ?, kept_count = ?, trashed_count = ? WHERE id = ?',
    [session.currentPhotoIndex, session.keptCount, session.trashedCount, session.id],
  );
}

/**
 * Get the most recent incomplete session (no completedAt) for resume.
 * Returns null if no incomplete session exists.
 */
export async function getLastSession(): Promise<ReviewSession | null> {
  const db = getDatabase();
  const row = await db.getFirstAsync<SessionRow>(
    'SELECT id, started_at, completed_at, current_photo_index, total_photos, kept_count, trashed_count, sort_order FROM sessions WHERE completed_at IS NULL ORDER BY started_at DESC LIMIT 1',
  );
  return row ? rowToSession(row) : null;
}

/**
 * Mark a session as complete by setting the completedAt timestamp.
 */
export async function markSessionComplete(sessionId: string): Promise<void> {
  const db = getDatabase();
  await db.runAsync(
    'UPDATE sessions SET completed_at = ? WHERE id = ?',
    [Date.now(), sessionId],
  );
}
