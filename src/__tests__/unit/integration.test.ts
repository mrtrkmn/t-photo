// Integration Tests - Full swipe flow, session resume, trash → permanent delete pipeline
// Exercises multiple services together: ActionHandler + TrashManager + SwipeRepository +
// SessionRepository + useReviewStore

const mockRunAsync = jest.fn().mockResolvedValue({ changes: 1 });
const mockGetFirstAsync = jest.fn().mockResolvedValue(null);
const mockGetAllAsync = jest.fn().mockResolvedValue([]);
const mockDb = {
  runAsync: mockRunAsync,
  getFirstAsync: mockGetFirstAsync,
  getAllAsync: mockGetAllAsync,
  execAsync: jest.fn().mockResolvedValue(undefined),
  closeAsync: jest.fn().mockResolvedValue(undefined),
};

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue(mockDb),
}));

const mockDeleteAssetsAsync = jest.fn().mockResolvedValue(true);
jest.mock('expo-media-library', () => ({
  deleteAssetsAsync: (...args: unknown[]) => mockDeleteAssetsAsync(...args),
}));

import { initDatabase, closeDatabase } from '../../persistence/database';
import { processSwipe, clearLastAction, getLastAction } from '../../services/ActionHandler';
import { addToTrash, getTrashedPhotos, permanentlyDelete, removeFromTrash } from '../../services/TrashManager';
import { canUndo, undo } from '../../services/UndoController';
import { useReviewStore } from '../../store/useReviewStore';
import type { PhotoItem } from '../../types';

function makePhoto(id: string): PhotoItem {
  return {
    id,
    uri: `file:///photos/${id}.jpg`,
    thumbnailUri: `file:///thumbs/${id}.jpg`,
    dateTaken: new Date('2024-06-15'),
    width: 1920,
    height: 1080,
    filePath: `/photos/${id}.jpg`,
    fileSize: 2048000,
    mimeType: 'image/jpeg',
    location: null,
  };
}

describe('Integration: Full Swipe Flow', () => {
  const photos = [makePhoto('p1'), makePhoto('p2'), makePhoto('p3'), makePhoto('p4')];

  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
    clearLastAction();
    useReviewStore.getState().resetSession();
    useReviewStore.getState().startSession(photos, 'session-int', 'newest_first');
  });

  it('should persist a trashed swipe and update store state', async () => {
    // Swipe left (trash) on first photo
    const record = await processSwipe('p1', 'trashed', 'session-int');
    useReviewStore.getState().incrementTrashed();
    useReviewStore.getState().advancePhoto();

    // Verify swipe record was inserted
    expect(mockRunAsync).toHaveBeenCalledTimes(2);
    const [insertSql, insertParams] = mockRunAsync.mock.calls[0];
    expect(insertSql).toContain('INSERT INTO swipe_records');
    expect(insertParams[1]).toBe('p1');
    expect(insertParams[2]).toBe('trashed');

    // Verify session was advanced
    const [updateSql] = mockRunAsync.mock.calls[1];
    expect(updateSql).toContain('trashed_count = trashed_count + 1');

    // Verify store state
    const state = useReviewStore.getState();
    expect(state.currentPhotoIndex).toBe(1);
    expect(state.trashedCount).toBe(1);
    expect(state.keptCount).toBe(0);

    // Verify last action is stored for undo
    expect(getLastAction()).toBe(record);
  });

  it('should persist a kept swipe and update store state', async () => {
    const record = await processSwipe('p1', 'kept', 'session-int');
    useReviewStore.getState().incrementKept();
    useReviewStore.getState().advancePhoto();

    const [insertSql, insertParams] = mockRunAsync.mock.calls[0];
    expect(insertSql).toContain('INSERT INTO swipe_records');
    expect(insertParams[2]).toBe('kept');

    const [updateSql] = mockRunAsync.mock.calls[1];
    expect(updateSql).toContain('kept_count = kept_count + 1');

    const state = useReviewStore.getState();
    expect(state.currentPhotoIndex).toBe(1);
    expect(state.keptCount).toBe(1);
    expect(state.trashedCount).toBe(0);
    expect(getLastAction()).toBe(record);
  });

  it('should handle full flow: trash → keep → undo keep → verify restored', async () => {
    // Step 1: Swipe left (trash) on p1
    await processSwipe('p1', 'trashed', 'session-int');
    useReviewStore.getState().incrementTrashed();
    useReviewStore.getState().advancePhoto();

    expect(useReviewStore.getState().currentPhotoIndex).toBe(1);
    expect(useReviewStore.getState().trashedCount).toBe(1);

    // Step 2: Swipe right (keep) on p2
    await processSwipe('p2', 'kept', 'session-int');
    useReviewStore.getState().incrementKept();
    useReviewStore.getState().advancePhoto();

    expect(useReviewStore.getState().currentPhotoIndex).toBe(2);
    expect(useReviewStore.getState().keptCount).toBe(1);
    expect(useReviewStore.getState().trashedCount).toBe(1);

    // Step 3: Undo the last swipe (kept p2)
    expect(canUndo()).toBe(true);
    mockRunAsync.mockClear();

    const restored = await undo();

    // Undo should delete swipe record, delete summary, decrement session
    expect(mockRunAsync).toHaveBeenCalledTimes(3);
    // 1st: DELETE FROM swipe_records
    expect(mockRunAsync.mock.calls[0][0]).toContain('DELETE FROM swipe_records');
    // 2nd: DELETE FROM summaries (kept undo)
    expect(mockRunAsync.mock.calls[1][0]).toContain('DELETE FROM summaries');
    // 3rd: UPDATE sessions decrement
    expect(mockRunAsync.mock.calls[2][0]).toContain('current_photo_index = current_photo_index - 1');
    expect(mockRunAsync.mock.calls[2][0]).toContain('kept_count = kept_count - 1');

    // Store should be restored
    const state = useReviewStore.getState();
    expect(state.currentPhotoIndex).toBe(1);
    expect(state.keptCount).toBe(0);
    expect(state.trashedCount).toBe(1);
    expect(state.lastSwipeAction).toBeNull();

    // Restored photo should be p2
    expect(restored).not.toBeNull();
    expect(restored!.id).toBe('p2');

    // canUndo should be false after undo
    expect(canUndo()).toBe(false);
  });

  it('should handle multiple sequential swipes and track counts correctly', async () => {
    // Swipe all 4 photos: trash, keep, trash, keep
    const actions: Array<'trashed' | 'kept'> = ['trashed', 'kept', 'trashed', 'kept'];

    for (let i = 0; i < photos.length; i++) {
      await processSwipe(photos[i].id, actions[i], 'session-int');
      if (actions[i] === 'kept') {
        useReviewStore.getState().incrementKept();
      } else {
        useReviewStore.getState().incrementTrashed();
      }
      useReviewStore.getState().advancePhoto();
    }

    const state = useReviewStore.getState();
    expect(state.currentPhotoIndex).toBe(4);
    expect(state.keptCount).toBe(2);
    expect(state.trashedCount).toBe(2);
    expect(state.totalPhotos).toBe(4);

    // 4 swipes × 2 DB calls each = 8 total
    expect(mockRunAsync).toHaveBeenCalledTimes(8);
  });
});

describe('Integration: Session Resume After App Kill', () => {
  const photos = [makePhoto('p1'), makePhoto('p2'), makePhoto('p3'), makePhoto('p4'), makePhoto('p5')];

  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
    clearLastAction();
    useReviewStore.getState().resetSession();
  });

  it('should save session state after swipes and restore on resume', async () => {
    // Start a session
    useReviewStore.getState().startSession(photos, 'session-resume', 'newest_first');

    // Swipe 3 photos: keep, trash, keep
    await processSwipe('p1', 'kept', 'session-resume');
    useReviewStore.getState().incrementKept();
    useReviewStore.getState().advancePhoto();

    await processSwipe('p2', 'trashed', 'session-resume');
    useReviewStore.getState().incrementTrashed();
    useReviewStore.getState().advancePhoto();

    await processSwipe('p3', 'kept', 'session-resume');
    useReviewStore.getState().incrementKept();
    useReviewStore.getState().advancePhoto();

    // Capture state before "app kill"
    const stateBeforeKill = useReviewStore.getState();
    expect(stateBeforeKill.currentPhotoIndex).toBe(3);
    expect(stateBeforeKill.keptCount).toBe(2);
    expect(stateBeforeKill.trashedCount).toBe(1);

    // Simulate app kill: reset the store completely
    useReviewStore.getState().resetSession();
    clearLastAction();

    const resetState = useReviewStore.getState();
    expect(resetState.currentPhotoIndex).toBe(0);
    expect(resetState.keptCount).toBe(0);
    expect(resetState.sessionId).toBeNull();

    // Simulate session restore (as if getLastSession returned saved data)
    useReviewStore.getState().restoreSession({
      currentPhotoIndex: stateBeforeKill.currentPhotoIndex,
      keptCount: stateBeforeKill.keptCount,
      trashedCount: stateBeforeKill.trashedCount,
      totalPhotos: stateBeforeKill.totalPhotos,
      photoQueue: photos,
      sessionId: 'session-resume',
      sortOrder: 'newest_first',
    });

    // Verify restored state matches pre-kill state
    const restoredState = useReviewStore.getState();
    expect(restoredState.currentPhotoIndex).toBe(3);
    expect(restoredState.keptCount).toBe(2);
    expect(restoredState.trashedCount).toBe(1);
    expect(restoredState.totalPhotos).toBe(5);
    expect(restoredState.sessionId).toBe('session-resume');
    expect(restoredState.sortOrder).toBe('newest_first');

    // The current photo should be p4 (index 3)
    expect(restoredState.photoQueue[restoredState.currentPhotoIndex].id).toBe('p4');
  });

  it('should allow continuing to swipe after session restore', async () => {
    // Restore a session mid-way
    useReviewStore.getState().restoreSession({
      currentPhotoIndex: 2,
      keptCount: 1,
      trashedCount: 1,
      totalPhotos: 5,
      photoQueue: photos,
      sessionId: 'session-continue',
      sortOrder: 'oldest_first',
    });

    mockRunAsync.mockClear();

    // Continue swiping from where we left off
    await processSwipe('p3', 'kept', 'session-continue');
    useReviewStore.getState().incrementKept();
    useReviewStore.getState().advancePhoto();

    const state = useReviewStore.getState();
    expect(state.currentPhotoIndex).toBe(3);
    expect(state.keptCount).toBe(2);
    expect(state.trashedCount).toBe(1);

    // Verify DB calls used the correct session ID
    const [, params] = mockRunAsync.mock.calls[1];
    expect(params[0]).toBe('session-continue');
  });

  it('should reset lastSwipeAction to null on restore (no undo across kills)', async () => {
    useReviewStore.getState().startSession(photos, 'session-x', 'newest_first');

    await processSwipe('p1', 'kept', 'session-x');
    useReviewStore.getState().incrementKept();
    useReviewStore.getState().advancePhoto();

    expect(canUndo()).toBe(true);

    // Simulate kill + restore
    useReviewStore.getState().resetSession();
    clearLastAction();

    useReviewStore.getState().restoreSession({
      currentPhotoIndex: 1,
      keptCount: 1,
      trashedCount: 0,
      totalPhotos: 5,
      photoQueue: photos,
      sessionId: 'session-x',
      sortOrder: 'newest_first',
    });

    // After restore, undo should not be available
    expect(canUndo()).toBe(false);
    expect(useReviewStore.getState().lastSwipeAction).toBeNull();
  });
});

describe('Integration: Trash → Permanent Delete Pipeline', () => {
  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
    clearLastAction();
    useReviewStore.getState().resetSession();
  });

  it('should add photo to trash, verify in trash list, then permanently delete', async () => {
    const now = 1700000000000;

    // Step 1: Add photo to trash
    await addToTrash('photo-del-1', 30, now);

    expect(mockRunAsync).toHaveBeenCalledTimes(1);
    const [insertSql, insertParams] = mockRunAsync.mock.calls[0];
    expect(insertSql).toContain('INSERT OR REPLACE INTO trash');
    expect(insertParams[0]).toBe('photo-del-1');

    // Step 2: Verify photo appears in trash list
    const MS_PER_DAY = 24 * 60 * 60 * 1000;
    mockGetAllAsync.mockResolvedValueOnce([
      { photo_id: 'photo-del-1', trashed_at: now, expires_at: now + 30 * MS_PER_DAY },
    ]);

    const trashedPhotos = await getTrashedPhotos(now);
    expect(trashedPhotos).toHaveLength(1);
    expect(trashedPhotos[0].photoId).toBe('photo-del-1');
    expect(trashedPhotos[0].daysRemaining).toBe(30);

    // Step 3: Permanently delete
    mockRunAsync.mockClear();
    mockDeleteAssetsAsync.mockResolvedValueOnce(true);

    const result = await permanentlyDelete(['photo-del-1']);

    // Verify MediaLibrary.deleteAssetsAsync was called
    expect(mockDeleteAssetsAsync).toHaveBeenCalledTimes(1);
    expect(mockDeleteAssetsAsync).toHaveBeenCalledWith(['photo-del-1']);

    // Verify removed from trash table
    expect(mockRunAsync).toHaveBeenCalledTimes(1);
    expect(mockRunAsync.mock.calls[0][0]).toContain('DELETE FROM trash WHERE photo_id = ?');
    expect(mockRunAsync.mock.calls[0][1]).toEqual(['photo-del-1']);

    // Verify result
    expect(result.succeeded).toEqual(['photo-del-1']);
    expect(result.failed).toEqual([]);
  });

  it('should handle partial deletion failure: keep failed photos in trash', async () => {
    const now = 1700000000000;

    // Add multiple photos to trash
    await addToTrash('pd-1', 30, now);
    await addToTrash('pd-2', 30, now);
    await addToTrash('pd-3', 30, now);

    mockRunAsync.mockClear();

    // Simulate: pd-1 succeeds, pd-2 fails, pd-3 succeeds
    mockDeleteAssetsAsync
      .mockResolvedValueOnce(true)
      .mockRejectedValueOnce(new Error('Permission denied'))
      .mockResolvedValueOnce(true);

    const result = await permanentlyDelete(['pd-1', 'pd-2', 'pd-3']);

    expect(result.succeeded).toEqual(['pd-1', 'pd-3']);
    expect(result.failed).toEqual([{ photoId: 'pd-2', error: 'Permission denied' }]);

    // removeFromTrash should only be called for succeeded photos (pd-1 and pd-3)
    const deleteFromTrashCalls = mockRunAsync.mock.calls.filter(
      ([sql]: [string]) => sql.includes('DELETE FROM trash'),
    );
    expect(deleteFromTrashCalls).toHaveLength(2);
    expect(deleteFromTrashCalls[0][1]).toEqual(['pd-1']);
    expect(deleteFromTrashCalls[1][1]).toEqual(['pd-3']);
  });

  it('should integrate swipe-to-trash with permanent delete pipeline', async () => {
    const photos = [makePhoto('flow-1'), makePhoto('flow-2')];
    useReviewStore.getState().startSession(photos, 'session-del', 'newest_first');

    // Step 1: Swipe left to trash flow-1
    await processSwipe('flow-1', 'trashed', 'session-del');
    useReviewStore.getState().incrementTrashed();
    useReviewStore.getState().advancePhoto();

    // Step 2: Add to trash table (normally done by the swipe handler)
    await addToTrash('flow-1', 30);

    // Verify store state
    expect(useReviewStore.getState().trashedCount).toBe(1);
    expect(useReviewStore.getState().currentPhotoIndex).toBe(1);

    // Step 3: Verify in trash list
    const MS_PER_DAY = 24 * 60 * 60 * 1000;
    const now = Date.now();
    mockGetAllAsync.mockResolvedValueOnce([
      { photo_id: 'flow-1', trashed_at: now, expires_at: now + 30 * MS_PER_DAY },
    ]);

    const trashed = await getTrashedPhotos(now);
    expect(trashed).toHaveLength(1);
    expect(trashed[0].photoId).toBe('flow-1');

    // Step 4: Permanently delete
    mockRunAsync.mockClear();
    mockDeleteAssetsAsync.mockClear();
    mockDeleteAssetsAsync.mockResolvedValueOnce(true);

    const deleteResult = await permanentlyDelete(['flow-1']);

    expect(mockDeleteAssetsAsync).toHaveBeenCalledWith(['flow-1']);
    expect(deleteResult.succeeded).toEqual(['flow-1']);
    expect(deleteResult.failed).toEqual([]);

    // Step 5: Verify removed from trash
    mockGetAllAsync.mockResolvedValueOnce([]);
    const trashedAfterDelete = await getTrashedPhotos(now);
    expect(trashedAfterDelete).toHaveLength(0);
  });

  it('should handle empty permanent delete gracefully', async () => {
    const result = await permanentlyDelete([]);
    expect(result.succeeded).toEqual([]);
    expect(result.failed).toEqual([]);
    expect(mockDeleteAssetsAsync).not.toHaveBeenCalled();
  });
});
