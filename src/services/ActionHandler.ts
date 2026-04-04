// Photo Swipe Reviewer - Action Handler Service
import { getDatabase } from '../persistence/database';
import type { SwipeAction, SwipeRecord } from '../types';

/**
 * Generates a UUID v4 string.
 * Uses expo-crypto when available, falls back to Math.random.
 */
export function generateUUID(): string {
  // Simple UUID v4 generator (no external dependency needed)
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** In-memory reference to the last processed swipe for undo support. */
let lastAction: SwipeRecord | null = null;

/**
 * Processes a swipe action: persists a SwipeRecord to SQLite and
 * advances the session state (currentPhotoIndex, keptCount/trashedCount).
 *
 * @param photoId  The device asset ID of the swiped photo.
 * @param action   'kept' or 'trashed'.
 * @param sessionId  The current review session ID.
 */
export async function processSwipe(
  photoId: string,
  action: SwipeAction,
  sessionId: string,
): Promise<SwipeRecord> {
  const db = getDatabase();

  const record: SwipeRecord = {
    id: generateUUID(),
    photoId,
    action,
    timestamp: new Date(),
    sessionId,
  };

  // 1. Insert swipe record
  await db.runAsync(
    'INSERT INTO swipe_records (id, photo_id, action, timestamp, session_id) VALUES (?, ?, ?, ?, ?)',
    [record.id, record.photoId, record.action, record.timestamp.getTime(), record.sessionId],
  );

  // 2. Advance session state
  const countColumn = action === 'kept' ? 'kept_count' : 'trashed_count';
  await db.runAsync(
    `UPDATE sessions SET current_photo_index = current_photo_index + 1, ${countColumn} = ${countColumn} + 1 WHERE id = ?`,
    [sessionId],
  );

  // 3. Store for undo support
  lastAction = record;

  return record;
}

/**
 * Returns the most recent SwipeRecord (for undo support), or null if none.
 */
export function getLastAction(): SwipeRecord | null {
  return lastAction;
}

/**
 * Clears the last action reference. Called after a successful undo.
 */
export function clearLastAction(): void {
  lastAction = null;
}
