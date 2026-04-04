// Photo Swipe Reviewer - Undo Controller Service
import { getLastAction, clearLastAction } from './ActionHandler';
import { removeFromTrash } from './TrashManager';
import { deleteSwipeRecord } from '../persistence/SwipeRepository';
import { deleteSummary } from '../persistence/SummaryRepository';
import { getDatabase } from '../persistence/database';
import { useReviewStore } from '../store/useReviewStore';
import type { PhotoItem } from '../types';

/**
 * Returns true if there is exactly one last action available to undo.
 */
export function canUndo(): boolean {
  return getLastAction() !== null;
}

/**
 * Reverses the last swipe action:
 * 1. Deletes the swipe record from the database
 * 2. If trashed: removes from trash table
 * 3. If kept: deletes associated summary
 * 4. Decrements the session index in the sessions table
 * 5. Clears the last action reference
 * 6. Updates the Zustand store
 * 7. Returns the restored PhotoItem
 *
 * Returns null if there is nothing to undo.
 */
export async function undo(): Promise<PhotoItem | null> {
  const lastAction = getLastAction();
  if (!lastAction) {
    return null;
  }

  const { id, photoId, action, sessionId } = lastAction;

  // 1. Delete the swipe record
  await deleteSwipeRecord(id);

  // 2. Reverse action-specific side effects
  if (action === 'trashed') {
    await removeFromTrash(photoId);
  } else {
    // kept — delete associated summary (may not exist yet, that's fine)
    await deleteSummary(photoId);
  }

  // 3. Decrement session index and the relevant count
  const db = getDatabase();
  const countColumn = action === 'kept' ? 'kept_count' : 'trashed_count';
  await db.runAsync(
    `UPDATE sessions SET current_photo_index = current_photo_index - 1, ${countColumn} = ${countColumn} - 1 WHERE id = ?`,
    [sessionId],
  );

  // 4. Clear the last action (only one undo allowed)
  clearLastAction();

  // 5. Update Zustand store
  useReviewStore.getState().undoLastSwipe();

  // 6. Return the restored photo from the queue
  const store = useReviewStore.getState();
  const restoredPhoto = store.photoQueue[store.currentPhotoIndex] ?? null;

  return restoredPhoto;
}
