const mockRunAsync = jest.fn().mockResolvedValue({ changes: 1 });
const mockDb = {
  runAsync: mockRunAsync,
  getFirstAsync: jest.fn().mockResolvedValue(null),
  getAllAsync: jest.fn().mockResolvedValue([]),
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
import { canUndo, undo } from '../../services/UndoController';
import { processSwipe, clearLastAction, getLastAction } from '../../services/ActionHandler';
import { useReviewStore } from '../../store/useReviewStore';
import type { PhotoItem } from '../../types';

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

describe('UndoController', () => {
  const photos = [makePhoto('p1'), makePhoto('p2'), makePhoto('p3')];

  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
    clearLastAction();
    useReviewStore.getState().resetSession();
    useReviewStore.getState().startSession(photos, 'session-1', 'newest_first');
  });

  describe('canUndo', () => {
    it('should return false when no action has been performed', () => {
      expect(canUndo()).toBe(false);
    });

    it('should return true after a swipe action', async () => {
      await processSwipe('p1', 'kept', 'session-1');
      expect(canUndo()).toBe(true);
    });

    it('should return false after clearLastAction is called', async () => {
      await processSwipe('p1', 'trashed', 'session-1');
      clearLastAction();
      expect(canUndo()).toBe(false);
    });
  });

  describe('undo', () => {
    it('should return null when there is nothing to undo', async () => {
      const result = await undo();
      expect(result).toBeNull();
    });

    it('should delete the swipe record from the database', async () => {
      await processSwipe('p1', 'kept', 'session-1');
      mockRunAsync.mockClear();

      await undo();

      // First call: DELETE FROM swipe_records
      const [sql] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('DELETE FROM swipe_records');
    });

    it('should remove from trash when undoing a trashed photo', async () => {
      await processSwipe('p1', 'trashed', 'session-1');
      mockRunAsync.mockClear();

      await undo();

      // Second call should be DELETE FROM trash (removeFromTrash)
      const [sql, params] = mockRunAsync.mock.calls[1];
      expect(sql).toContain('DELETE FROM trash');
      expect(params[0]).toBe('p1');
    });

    it('should delete summary when undoing a kept photo', async () => {
      await processSwipe('p1', 'kept', 'session-1');
      mockRunAsync.mockClear();

      await undo();

      // Second call should be DELETE FROM summaries (deleteSummary)
      const [sql, params] = mockRunAsync.mock.calls[1];
      expect(sql).toContain('DELETE FROM summaries');
      expect(params[0]).toBe('p1');
    });

    it('should decrement session index and kept_count for kept undo', async () => {
      await processSwipe('p1', 'kept', 'session-1');
      mockRunAsync.mockClear();

      await undo();

      // Third call: UPDATE sessions decrement
      const [sql, params] = mockRunAsync.mock.calls[2];
      expect(sql).toContain('current_photo_index = current_photo_index - 1');
      expect(sql).toContain('kept_count = kept_count - 1');
      expect(params[0]).toBe('session-1');
    });

    it('should decrement session index and trashed_count for trashed undo', async () => {
      await processSwipe('p1', 'trashed', 'session-1');
      mockRunAsync.mockClear();

      await undo();

      const [sql, params] = mockRunAsync.mock.calls[2];
      expect(sql).toContain('current_photo_index = current_photo_index - 1');
      expect(sql).toContain('trashed_count = trashed_count - 1');
      expect(params[0]).toBe('session-1');
    });

    it('should clear the last action after undo', async () => {
      await processSwipe('p1', 'kept', 'session-1');
      expect(getLastAction()).not.toBeNull();

      await undo();

      expect(getLastAction()).toBeNull();
    });

    it('should update the Zustand store (decrement index and count)', async () => {
      // Simulate the store advancing after a swipe
      useReviewStore.getState().incrementKept();
      useReviewStore.getState().advancePhoto();

      await processSwipe('p1', 'kept', 'session-1');

      const stateBefore = useReviewStore.getState();
      expect(stateBefore.currentPhotoIndex).toBe(1);
      expect(stateBefore.keptCount).toBe(1);

      await undo();

      const stateAfter = useReviewStore.getState();
      expect(stateAfter.currentPhotoIndex).toBe(0);
      expect(stateAfter.keptCount).toBe(0);
      expect(stateAfter.lastSwipeAction).toBeNull();
    });

    it('should return the restored PhotoItem', async () => {
      useReviewStore.getState().incrementKept();
      useReviewStore.getState().advancePhoto();

      await processSwipe('p1', 'kept', 'session-1');
      const restored = await undo();

      expect(restored).not.toBeNull();
      expect(restored!.id).toBe('p1');
    });

    it('should not allow a second undo (canUndo returns false after undo)', async () => {
      await processSwipe('p1', 'kept', 'session-1');
      await undo();

      expect(canUndo()).toBe(false);
      const result = await undo();
      expect(result).toBeNull();
    });
  });
});
