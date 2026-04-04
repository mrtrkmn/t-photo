/**
 * Property tests for Properties 1-4:
 *   1. Swipe action correctly updates photo status
 *   2. Swipe action persistence round-trip
 *   3. Undo reverses last swipe
 *   4. Trash lifecycle invariant
 *
 * Feature: photo-swipe-reviewer
 */
import * as fc from 'fast-check';
import { arbitraryPhotoItem, arbitrarySwipeAction } from './generators';
import type { PhotoItem, SwipeAction } from '../../types';

// ── Mock database ──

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

jest.mock('expo-media-library', () => ({
  deleteAssetsAsync: jest.fn().mockResolvedValue(true),
}));

import { initDatabase, closeDatabase } from '../../persistence/database';
import { processSwipe, clearLastAction, getLastAction } from '../../services/ActionHandler';
import { canUndo, undo } from '../../services/UndoController';
import { addToTrash, getTrashedPhotos, computeExpiresAt } from '../../services/TrashManager';
import { useReviewStore } from '../../store/useReviewStore';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function makePhoto(id: string): PhotoItem {
  return {
    id,
    uri: `file:///photos/${id}.jpg`,
    thumbnailUri: `file:///thumbs/${id}.jpg`,
    dateTaken: new Date('2024-01-15'),
    width: 1920,
    height: 1080,
    filePath: `/photos/${id}.jpg`,
    fileSize: 2048000,
    mimeType: 'image/jpeg',
    location: null,
  };
}

describe('Property Tests: Properties 1-4', () => {
  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
    clearLastAction();
    useReviewStore.getState().resetSession();
  });

  /**
   * Property 1: Swipe action correctly updates photo status
   *
   * For any photo and any swipe direction, after processing, the photo's status
   * should be 'trashed' for left and 'kept' for right, and the current photo
   * index should advance by 1.
   *
   * **Validates: Requirements 4.2, 5.2**
   */
  it('Property 1: Swipe action correctly updates photo status', async () => {
    await fc.assert(
      fc.asyncProperty(
        arbitraryPhotoItem,
        arbitrarySwipeAction,
        async (photo: PhotoItem, action: SwipeAction) => {
          // Reset state for each iteration
          jest.clearAllMocks();
          clearLastAction();
          useReviewStore.getState().resetSession();

          const photos = [makePhoto(photo.id), makePhoto('next-photo')];
          useReviewStore.getState().startSession(photos, 'session-prop1', 'newest_first');

          const indexBefore = useReviewStore.getState().currentPhotoIndex;

          // Simulate store updates that happen in the real swipe flow
          if (action === 'kept') {
            useReviewStore.getState().incrementKept();
          } else {
            useReviewStore.getState().incrementTrashed();
          }
          useReviewStore.getState().advancePhoto();

          // Process the swipe through ActionHandler
          const record = await processSwipe(photo.id, action, 'session-prop1');

          // Verify: action matches
          expect(record.action).toBe(action);
          expect(record.photoId).toBe(photo.id);

          // Verify: the DB was called with correct action
          const insertCall = mockRunAsync.mock.calls.find(
            (call: unknown[]) => (call[0] as string).includes('INSERT INTO swipe_records'),
          );
          expect(insertCall).toBeDefined();
          expect(insertCall![1][2]).toBe(action); // action column

          // Verify: session update increments the correct count column
          const updateCall = mockRunAsync.mock.calls.find(
            (call: unknown[]) => (call[0] as string).includes('UPDATE sessions'),
          );
          expect(updateCall).toBeDefined();
          if (action === 'kept') {
            expect(updateCall![0]).toContain('kept_count = kept_count + 1');
          } else {
            expect(updateCall![0]).toContain('trashed_count = trashed_count + 1');
          }

          // Verify: current photo index advanced by 1
          const indexAfter = useReviewStore.getState().currentPhotoIndex;
          expect(indexAfter).toBe(indexBefore + 1);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Property 2: Swipe action persistence round-trip
   *
   * For any swipe action on any photo, after processing, querying the persistence
   * layer by photo ID should return a SwipeRecord with matching photoId, action
   * type, sessionId, and non-null timestamp.
   *
   * **Validates: Requirements 4.5, 5.4, 8.3**
   */
  it('Property 2: Swipe action persistence round-trip', async () => {
    await fc.assert(
      fc.asyncProperty(
        arbitraryPhotoItem,
        arbitrarySwipeAction,
        fc.uuid(),
        async (photo: PhotoItem, action: SwipeAction, sessionId: string) => {
          jest.clearAllMocks();
          clearLastAction();
          useReviewStore.getState().resetSession();

          const photos = [makePhoto(photo.id)];
          useReviewStore.getState().startSession(photos, sessionId, 'newest_first');

          // Process the swipe
          const record = await processSwipe(photo.id, action, sessionId);

          // Verify the returned record has matching fields
          expect(record.photoId).toBe(photo.id);
          expect(record.action).toBe(action);
          expect(record.sessionId).toBe(sessionId);
          expect(record.timestamp).toBeInstanceOf(Date);
          expect(record.timestamp.getTime()).toBeGreaterThan(0);

          // Verify the INSERT was called with matching values
          const insertCall = mockRunAsync.mock.calls.find(
            (call: unknown[]) => (call[0] as string).includes('INSERT INTO swipe_records'),
          );
          expect(insertCall).toBeDefined();
          const params = insertCall![1] as unknown[];
          expect(params[1]).toBe(photo.id);     // photo_id
          expect(params[2]).toBe(action);        // action
          expect(params[3]).toBeGreaterThan(0);  // timestamp (non-null)
          expect(params[4]).toBe(sessionId);     // session_id
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Property 3: Undo reverses last swipe
   *
   * For any photo that has been swiped, performing an undo should restore the
   * photo to its pre-swipe state: no kept/trashed status, index decreases by 1,
   * if trashed it should not appear in Recently Deleted, and if kept its summary
   * should be discarded. After one undo, canUndo() should return false.
   *
   * **Validates: Requirements 6.2, 6.3, 6.4, 6.5**
   */
  it('Property 3: Undo reverses last swipe', async () => {
    await fc.assert(
      fc.asyncProperty(
        arbitraryPhotoItem,
        arbitrarySwipeAction,
        async (photo: PhotoItem, action: SwipeAction) => {
          jest.clearAllMocks();
          clearLastAction();
          useReviewStore.getState().resetSession();

          const photos = [makePhoto(photo.id), makePhoto('next-photo')];
          useReviewStore.getState().startSession(photos, 'session-prop3', 'newest_first');

          const indexBefore = useReviewStore.getState().currentPhotoIndex;
          const keptBefore = useReviewStore.getState().keptCount;
          const trashedBefore = useReviewStore.getState().trashedCount;

          // Simulate the full swipe flow (store + persistence)
          if (action === 'kept') {
            useReviewStore.getState().incrementKept();
          } else {
            useReviewStore.getState().incrementTrashed();
          }
          useReviewStore.getState().advancePhoto();
          await processSwipe(photo.id, action, 'session-prop3');

          // Verify swipe happened
          expect(canUndo()).toBe(true);
          expect(useReviewStore.getState().currentPhotoIndex).toBe(indexBefore + 1);

          // Clear mock calls to isolate undo calls
          mockRunAsync.mockClear();

          // Perform undo
          await undo();

          // Verify: index decreased by 1 back to original
          expect(useReviewStore.getState().currentPhotoIndex).toBe(indexBefore);

          // Verify: counts restored
          expect(useReviewStore.getState().keptCount).toBe(keptBefore);
          expect(useReviewStore.getState().trashedCount).toBe(trashedBefore);

          // Verify: lastSwipeAction cleared (no kept/trashed status)
          expect(useReviewStore.getState().lastSwipeAction).toBeNull();

          // Verify: if trashed, removeFromTrash was called (DELETE FROM trash)
          if (action === 'trashed') {
            const trashDeleteCall = mockRunAsync.mock.calls.find(
              (call: unknown[]) => (call[0] as string).includes('DELETE FROM trash'),
            );
            expect(trashDeleteCall).toBeDefined();
          }

          // Verify: if kept, deleteSummary was called (DELETE FROM summaries)
          if (action === 'kept') {
            const summaryDeleteCall = mockRunAsync.mock.calls.find(
              (call: unknown[]) => (call[0] as string).includes('DELETE FROM summaries'),
            );
            expect(summaryDeleteCall).toBeDefined();
          }

          // Verify: canUndo returns false after one undo
          expect(canUndo()).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Property 4: Trash lifecycle invariant
   *
   * For any photo marked as trashed, it should appear in the Recently Deleted
   * list, and its expiresAt date should equal trashedAt plus the configured
   * retention period in days.
   *
   * **Validates: Requirements 4.3, 4.4**
   */
  it('Property 4: Trash lifecycle invariant', async () => {
    await fc.assert(
      fc.asyncProperty(
        arbitraryPhotoItem,
        fc.constantFrom(7, 14, 30),
        fc.integer({ min: 1_000_000_000_000, max: 1_800_000_000_000 }),
        async (photo: PhotoItem, retentionDays: number, nowMs: number) => {
          jest.clearAllMocks();

          // Add photo to trash
          await addToTrash(photo.id, retentionDays, nowMs);

          // Verify: INSERT was called with correct expiresAt
          const insertCall = mockRunAsync.mock.calls.find(
            (call: unknown[]) => (call[0] as string).includes('INSERT OR REPLACE INTO trash'),
          );
          expect(insertCall).toBeDefined();
          const params = insertCall![1] as unknown[];
          const storedTrashedAt = params[1] as number;
          const storedExpiresAt = params[2] as number;

          // expiresAt = trashedAt + retentionDays * MS_PER_DAY
          expect(storedTrashedAt).toBe(nowMs);
          expect(storedExpiresAt).toBe(computeExpiresAt(nowMs, retentionDays));
          expect(storedExpiresAt).toBe(nowMs + retentionDays * MS_PER_DAY);

          // Verify: getTrashedPhotos returns the photo in Recently Deleted
          mockGetAllAsync.mockResolvedValueOnce([
            {
              photo_id: photo.id,
              trashed_at: storedTrashedAt,
              expires_at: storedExpiresAt,
            },
          ]);

          const trashedPhotos = await getTrashedPhotos(nowMs);
          expect(trashedPhotos.length).toBe(1);
          expect(trashedPhotos[0].photoId).toBe(photo.id);
          expect(trashedPhotos[0].expiresAt.getTime()).toBe(storedExpiresAt);
          expect(trashedPhotos[0].trashedAt.getTime()).toBe(storedTrashedAt);

          // Verify: expiresAt = trashedAt + retentionDays
          expect(trashedPhotos[0].expiresAt.getTime()).toBe(
            trashedPhotos[0].trashedAt.getTime() + retentionDays * MS_PER_DAY,
          );
        },
      ),
      { numRuns: 100 },
    );
  });
});
