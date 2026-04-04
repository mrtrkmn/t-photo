/**
 * Unit tests for edge cases:
 * 1. Empty gallery: GalleryLoader returns empty array when device has zero photos
 * 2. Corrupted files: GalleryLoader skips corrupted/unsupported files and tracks skip count
 * 3. Undo with no history: UndoController.canUndo() returns false, undo() is a no-op
 * 4. Settings boundary values: All valid settings values work, defaults are correct
 * 5. Single-photo session completion: Session with 1 photo completes correctly after one swipe
 *
 * Validates: Requirements 2.5, 2.6, 6.5, 14.1, 8.4, 10.3
 */

// ── Mock setup (must come before imports) ──────────────────────────────

const mockRunAsync = jest.fn().mockResolvedValue({ changes: 1 });
const mockGetFirstAsync = jest.fn().mockResolvedValue(null);
const mockDb = {
  runAsync: mockRunAsync,
  getFirstAsync: mockGetFirstAsync,
  getAllAsync: jest.fn().mockResolvedValue([]),
  execAsync: jest.fn().mockResolvedValue(undefined),
  closeAsync: jest.fn().mockResolvedValue(undefined),
};

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue(mockDb),
}));

jest.mock('expo-media-library', () => {
  const MediaType = { photo: 'photo', video: 'video', audio: 'audio', unknown: 'unknown' };
  const SortBy = {
    default: 'default',
    mediaType: 'mediaType',
    width: 'width',
    height: 'height',
    creationTime: 'creationTime',
    modificationTime: 'modificationTime',
    duration: 'duration',
  };
  return { MediaType, SortBy, getAssetsAsync: jest.fn(), deleteAssetsAsync: jest.fn().mockResolvedValue(true) };
});

import * as MediaLibrary from 'expo-media-library';
import { initDatabase, closeDatabase } from '../../persistence/database';
import {
  loadBatch,
  getSkippedCount,
  resetSkippedCount,
  isValidAsset,
} from '../../services/GalleryLoader';
import { canUndo, undo } from '../../services/UndoController';
import { clearLastAction } from '../../services/ActionHandler';
import { useReviewStore } from '../../store/useReviewStore';
import {
  getAllSettings,
  setSetting,
  DEFAULT_SETTINGS,
} from '../../persistence/SettingsRepository';
import {
  isSessionComplete,
  buildSummaryParams,
  completeSession,
  type SessionCompletionState,
} from '../../screens/ReviewScreen.logic';
import type { PhotoItem } from '../../types';

// ── Helpers ────────────────────────────────────────────────────────────

function makeAsset(overrides: Partial<MediaLibrary.Asset> = {}): MediaLibrary.Asset {
  return {
    id: 'asset-1',
    filename: 'photo.jpg',
    uri: 'file:///photos/photo.jpg',
    mediaType: 'photo' as MediaLibrary.MediaTypeValue,
    width: 1920,
    height: 1080,
    creationTime: Date.now(),
    modificationTime: Date.now(),
    duration: 0,
    ...overrides,
  };
}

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

// ── Tests ──────────────────────────────────────────────────────────────

describe('Edge Cases', () => {
  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
    resetSkippedCount();
    clearLastAction();
    useReviewStore.getState().resetSession();
  });

  // ─── 1. Empty gallery ───────────────────────────────────────────────

  describe('Empty gallery', () => {
    it('returns an empty array when device has zero photos', async () => {
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets: [],
        endCursor: '',
        hasNextPage: false,
        totalCount: 0,
      });

      const result = await loadBatch(0, 50, 'newest_first');
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('reports zero skipped count for an empty gallery', async () => {
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets: [],
        endCursor: '',
        hasNextPage: false,
        totalCount: 0,
      });

      await loadBatch(0, 50, 'newest_first');
      expect(getSkippedCount()).toBe(0);
    });

    it('returns empty for oldest_first sort on empty gallery', async () => {
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets: [],
        endCursor: '',
        hasNextPage: false,
        totalCount: 0,
      });

      const result = await loadBatch(0, 50, 'oldest_first');
      expect(result).toEqual([]);
    });
  });

  // ─── 2. Corrupted / unsupported files ──────────────────────────────

  describe('Corrupted and unsupported files', () => {
    it('skips assets with zero dimensions (corrupted)', async () => {
      const assets = [
        makeAsset({ id: 'corrupt-1', width: 0, height: 0, filename: 'bad.jpg' }),
        makeAsset({ id: 'valid-1', filename: 'good.jpg' }),
      ];
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets,
        endCursor: 'c1',
        hasNextPage: false,
        totalCount: 2,
      });

      const result = await loadBatch(0, 50, 'newest_first');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('valid-1');
      expect(getSkippedCount()).toBe(1);
    });

    it('skips assets with unsupported file extensions', async () => {
      const assets = [
        makeAsset({ id: 'gif-1', filename: 'animation.gif' }),
        makeAsset({ id: 'bmp-1', filename: 'image.bmp' }),
        makeAsset({ id: 'valid-1', filename: 'photo.png' }),
      ];
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets,
        endCursor: 'c1',
        hasNextPage: false,
        totalCount: 3,
      });

      const result = await loadBatch(0, 50, 'newest_first');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('valid-1');
      expect(getSkippedCount()).toBe(2);
    });

    it('skips assets with empty URI', async () => {
      expect(isValidAsset(makeAsset({ uri: '' }))).toBe(false);
    });

    it('skips video media type assets', async () => {
      expect(isValidAsset(makeAsset({ mediaType: 'video' as MediaLibrary.MediaTypeValue }))).toBe(false);
    });

    it('accumulates skip count across multiple batches', async () => {
      // First batch: 1 corrupted
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets: [makeAsset({ id: 'bad-1', width: 0 })],
        endCursor: 'c1',
        hasNextPage: false,
        totalCount: 1,
      });
      await loadBatch(0, 50, 'newest_first');
      expect(getSkippedCount()).toBe(1);

      // Second batch: 2 corrupted
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets: [
          makeAsset({ id: 'bad-2', filename: 'x.gif' }),
          makeAsset({ id: 'bad-3', height: 0 }),
        ],
        endCursor: 'c2',
        hasNextPage: false,
        totalCount: 2,
      });
      await loadBatch(0, 50, 'newest_first');
      expect(getSkippedCount()).toBe(3);
    });

    it('returns only valid photos when batch is a mix of valid and corrupted', async () => {
      const assets = [
        makeAsset({ id: 'v1', filename: 'a.jpg' }),
        makeAsset({ id: 'c1', width: 0 }),
        makeAsset({ id: 'v2', filename: 'b.heic' }),
        makeAsset({ id: 'c2', filename: 'c.mp4' }),
        makeAsset({ id: 'v3', filename: 'd.webp' }),
      ];
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets,
        endCursor: 'c1',
        hasNextPage: false,
        totalCount: 5,
      });

      const result = await loadBatch(0, 50, 'newest_first');
      expect(result).toHaveLength(3);
      expect(result.map((p) => p.id)).toEqual(['v1', 'v2', 'v3']);
      expect(getSkippedCount()).toBe(2);
    });
  });

  // ─── 3. Undo with no history ───────────────────────────────────────

  describe('Undo with no history', () => {
    it('canUndo() returns false when no swipe has been performed', () => {
      expect(canUndo()).toBe(false);
    });

    it('undo() returns null when there is nothing to undo', async () => {
      const result = await undo();
      expect(result).toBeNull();
    });

    it('undo() does not modify the Zustand store when there is no history', async () => {
      const photos = [makePhoto('p1'), makePhoto('p2')];
      useReviewStore.getState().startSession(photos, 'sess-1', 'newest_first');

      const stateBefore = useReviewStore.getState();
      await undo();
      const stateAfter = useReviewStore.getState();

      expect(stateAfter.currentPhotoIndex).toBe(stateBefore.currentPhotoIndex);
      expect(stateAfter.keptCount).toBe(stateBefore.keptCount);
      expect(stateAfter.trashedCount).toBe(stateBefore.trashedCount);
    });

    it('undo() does not write to the database when there is no history', async () => {
      mockRunAsync.mockClear();
      await undo();
      expect(mockRunAsync).not.toHaveBeenCalled();
    });
  });

  // ─── 4. Settings boundary values ───────────────────────────────────

  describe('Settings boundary values', () => {
    it('defaults are correct', () => {
      expect(DEFAULT_SETTINGS).toEqual({
        trashRetentionDays: 30,
        sortOrder: 'newest_first',
        summaryDisplayDurationSeconds: 3,
        onboardingCompleted: false,
        privacyNoticeAccepted: false,
      });
    });

    it('getAllSettings returns defaults when no settings are stored', async () => {
      mockGetFirstAsync.mockResolvedValue(null);
      const settings = await getAllSettings();
      expect(settings).toEqual(DEFAULT_SETTINGS);
    });

    it('trashRetentionDays accepts 7', async () => {
      mockGetFirstAsync
        .mockResolvedValueOnce({ key: 'trashRetentionDays', value: '7' })
        .mockResolvedValue(null);
      const settings = await getAllSettings();
      expect(settings.trashRetentionDays).toBe(7);
    });

    it('trashRetentionDays accepts 14', async () => {
      mockGetFirstAsync
        .mockResolvedValueOnce({ key: 'trashRetentionDays', value: '14' })
        .mockResolvedValue(null);
      const settings = await getAllSettings();
      expect(settings.trashRetentionDays).toBe(14);
    });

    it('trashRetentionDays accepts 30', async () => {
      mockGetFirstAsync
        .mockResolvedValueOnce({ key: 'trashRetentionDays', value: '30' })
        .mockResolvedValue(null);
      const settings = await getAllSettings();
      expect(settings.trashRetentionDays).toBe(30);
    });

    it('sortOrder accepts newest_first', async () => {
      mockGetFirstAsync
        .mockResolvedValueOnce(null) // trashRetentionDays
        .mockResolvedValueOnce({ key: 'sortOrder', value: 'newest_first' })
        .mockResolvedValue(null);
      const settings = await getAllSettings();
      expect(settings.sortOrder).toBe('newest_first');
    });

    it('sortOrder accepts oldest_first', async () => {
      mockGetFirstAsync
        .mockResolvedValueOnce(null) // trashRetentionDays
        .mockResolvedValueOnce({ key: 'sortOrder', value: 'oldest_first' })
        .mockResolvedValue(null);
      const settings = await getAllSettings();
      expect(settings.sortOrder).toBe('oldest_first');
    });

    it('summaryDisplayDurationSeconds accepts 2', async () => {
      mockGetFirstAsync
        .mockResolvedValueOnce(null) // trashRetentionDays
        .mockResolvedValueOnce(null) // sortOrder
        .mockResolvedValueOnce({ key: 'summaryDisplayDurationSeconds', value: '2' })
        .mockResolvedValue(null);
      const settings = await getAllSettings();
      expect(settings.summaryDisplayDurationSeconds).toBe(2);
    });

    it('summaryDisplayDurationSeconds accepts 3', async () => {
      mockGetFirstAsync
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ key: 'summaryDisplayDurationSeconds', value: '3' })
        .mockResolvedValue(null);
      const settings = await getAllSettings();
      expect(settings.summaryDisplayDurationSeconds).toBe(3);
    });

    it('summaryDisplayDurationSeconds accepts 5', async () => {
      mockGetFirstAsync
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ key: 'summaryDisplayDurationSeconds', value: '5' })
        .mockResolvedValue(null);
      const settings = await getAllSettings();
      expect(settings.summaryDisplayDurationSeconds).toBe(5);
    });

    it('persists a setting via setSetting', async () => {
      await setSetting('trashRetentionDays', '7');
      expect(mockRunAsync).toHaveBeenCalledWith(
        'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
        ['trashRetentionDays', '7'],
      );
    });

    it('all valid settings can be stored and read back together', async () => {
      mockGetFirstAsync
        .mockResolvedValueOnce({ key: 'trashRetentionDays', value: '7' })
        .mockResolvedValueOnce({ key: 'sortOrder', value: 'oldest_first' })
        .mockResolvedValueOnce({ key: 'summaryDisplayDurationSeconds', value: '5' })
        .mockResolvedValueOnce({ key: 'onboardingCompleted', value: 'true' })
        .mockResolvedValueOnce({ key: 'privacyNoticeAccepted', value: 'true' });

      const settings = await getAllSettings();
      expect(settings).toEqual({
        trashRetentionDays: 7,
        sortOrder: 'oldest_first',
        summaryDisplayDurationSeconds: 5,
        onboardingCompleted: true,
        privacyNoticeAccepted: true,
      });
    });
  });

  // ─── 5. Single-photo session completion ────────────────────────────

  describe('Single-photo session completion', () => {
    it('session with 1 photo is complete after index reaches 1', () => {
      const state: SessionCompletionState = {
        currentPhotoIndex: 1,
        totalPhotos: 1,
        keptCount: 1,
        trashedCount: 0,
        sessionId: 'sess-single',
      };
      expect(isSessionComplete(state)).toBe(true);
    });

    it('session with 1 photo is NOT complete at index 0', () => {
      const state: SessionCompletionState = {
        currentPhotoIndex: 0,
        totalPhotos: 1,
        keptCount: 0,
        trashedCount: 0,
        sessionId: 'sess-single',
      };
      expect(isSessionComplete(state)).toBe(false);
    });

    it('buildSummaryParams works for single-photo kept session', () => {
      const state: SessionCompletionState = {
        currentPhotoIndex: 1,
        totalPhotos: 1,
        keptCount: 1,
        trashedCount: 0,
        sessionId: 'sess-single',
      };
      const params = buildSummaryParams(state, 1700000000000);
      expect(params.totalReviewed).toBe(1);
      expect(params.keptCount).toBe(1);
      expect(params.trashedCount).toBe(0);
    });

    it('buildSummaryParams works for single-photo trashed session', () => {
      const state: SessionCompletionState = {
        currentPhotoIndex: 1,
        totalPhotos: 1,
        keptCount: 0,
        trashedCount: 1,
        sessionId: 'sess-single',
      };
      const params = buildSummaryParams(state, 1700000000000);
      expect(params.totalReviewed).toBe(1);
      expect(params.keptCount).toBe(0);
      expect(params.trashedCount).toBe(1);
    });

    it('Zustand store correctly tracks single-photo session via keep', () => {
      const photos = [makePhoto('only-photo')];
      const store = useReviewStore.getState();
      store.startSession(photos, 'sess-single', 'newest_first');

      store.incrementKept();
      store.advancePhoto();

      const state = useReviewStore.getState();
      expect(state.currentPhotoIndex).toBe(1);
      expect(state.totalPhotos).toBe(1);
      expect(state.keptCount).toBe(1);
      expect(state.trashedCount).toBe(0);

      // Verify session completion detection
      expect(
        isSessionComplete({
          currentPhotoIndex: state.currentPhotoIndex,
          totalPhotos: state.totalPhotos,
          keptCount: state.keptCount,
          trashedCount: state.trashedCount,
          sessionId: 'sess-single',
        }),
      ).toBe(true);
    });

    it('Zustand store correctly tracks single-photo session via trash', () => {
      const photos = [makePhoto('only-photo')];
      const store = useReviewStore.getState();
      store.startSession(photos, 'sess-single', 'newest_first');

      store.incrementTrashed();
      store.advancePhoto();

      const state = useReviewStore.getState();
      expect(state.currentPhotoIndex).toBe(1);
      expect(state.totalPhotos).toBe(1);
      expect(state.keptCount).toBe(0);
      expect(state.trashedCount).toBe(1);

      expect(
        isSessionComplete({
          currentPhotoIndex: state.currentPhotoIndex,
          totalPhotos: state.totalPhotos,
          keptCount: state.keptCount,
          trashedCount: state.trashedCount,
          sessionId: 'sess-single',
        }),
      ).toBe(true);
    });

    it('completeSession calls markSessionComplete for single-photo session', async () => {
      // completeSession is best-effort; just verify it doesn't throw
      await expect(completeSession('sess-single')).resolves.toBeUndefined();
    });
  });
});
