const mockRunAsync = jest.fn().mockResolvedValue({ changes: 0 });
const mockGetAllAsync = jest.fn().mockResolvedValue([]);
const mockDb = {
  runAsync: mockRunAsync,
  getAllAsync: mockGetAllAsync,
  getFirstAsync: jest.fn().mockResolvedValue(null),
  execAsync: jest.fn().mockResolvedValue(undefined),
  closeAsync: jest.fn().mockResolvedValue(undefined),
};

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue(mockDb),
}));

jest.mock('expo-media-library', () => ({
  deleteAssetsAsync: jest.fn().mockResolvedValue(true),
}));

const mockDeleteSwipeRecordByPhotoId = jest.fn().mockResolvedValue(undefined);
jest.mock('../../persistence/SwipeRepository', () => ({
  deleteSwipeRecordByPhotoId: (...args: unknown[]) => mockDeleteSwipeRecordByPhotoId(...args),
}));

import { initDatabase, closeDatabase } from '../../persistence/database';
import {
  computeExpiresAt,
  computeDaysRemaining,
  mapRowToTrashedPhoto,
  addToTrash,
  removeFromTrash,
  restorePhoto,
  getTrashedPhotos,
  purgeExpired,
  permanentlyDelete,
} from '../../services/TrashManager';
import * as MediaLibrary from 'expo-media-library';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

describe('TrashManager', () => {
  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
  });

  // ── Pure logic tests ──

  describe('computeExpiresAt', () => {
    it('should add retentionDays in ms to trashedAt', () => {
      const trashedAt = 1000000;
      const result = computeExpiresAt(trashedAt, 30);
      expect(result).toBe(trashedAt + 30 * MS_PER_DAY);
    });

    it('should handle 7-day retention', () => {
      const trashedAt = 0;
      expect(computeExpiresAt(trashedAt, 7)).toBe(7 * MS_PER_DAY);
    });

    it('should handle 14-day retention', () => {
      const trashedAt = 5000;
      expect(computeExpiresAt(trashedAt, 14)).toBe(5000 + 14 * MS_PER_DAY);
    });
  });

  describe('computeDaysRemaining', () => {
    it('should return 0 when already expired', () => {
      const now = 2000;
      const expiresAt = 1000;
      expect(computeDaysRemaining(expiresAt, now)).toBe(0);
    });

    it('should return 0 when exactly at expiration', () => {
      expect(computeDaysRemaining(1000, 1000)).toBe(0);
    });

    it('should ceil partial days', () => {
      const now = 0;
      const expiresAt = MS_PER_DAY * 1.5; // 1.5 days
      expect(computeDaysRemaining(expiresAt, now)).toBe(2);
    });

    it('should return exact days when evenly divisible', () => {
      const now = 0;
      const expiresAt = MS_PER_DAY * 5;
      expect(computeDaysRemaining(expiresAt, now)).toBe(5);
    });

    it('should return 1 for less than a full day remaining', () => {
      const now = 0;
      const expiresAt = 1; // 1ms remaining
      expect(computeDaysRemaining(expiresAt, now)).toBe(1);
    });
  });

  describe('mapRowToTrashedPhoto', () => {
    it('should map a database row to TrashedPhoto with computed daysRemaining', () => {
      const now = MS_PER_DAY * 10;
      const row = {
        photo_id: 'photo-1',
        trashed_at: MS_PER_DAY * 5,
        expires_at: MS_PER_DAY * 12,
      };

      const result = mapRowToTrashedPhoto(row, now);

      expect(result.photoId).toBe('photo-1');
      expect(result.trashedAt).toEqual(new Date(MS_PER_DAY * 5));
      expect(result.expiresAt).toEqual(new Date(MS_PER_DAY * 12));
      expect(result.daysRemaining).toBe(2);
    });

    it('should return 0 daysRemaining for expired entries', () => {
      const now = MS_PER_DAY * 20;
      const row = {
        photo_id: 'photo-2',
        trashed_at: MS_PER_DAY * 1,
        expires_at: MS_PER_DAY * 10,
      };

      const result = mapRowToTrashedPhoto(row, now);
      expect(result.daysRemaining).toBe(0);
    });
  });

  // ── Service function tests ──

  describe('addToTrash', () => {
    it('should insert with correct SQL and computed expiresAt', async () => {
      const now = 1700000000000;
      await addToTrash('photo-1', 30, now);

      expect(mockRunAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('INSERT OR REPLACE INTO trash');
      expect(params).toEqual([
        'photo-1',
        now,
        now + 30 * MS_PER_DAY,
      ]);
    });

    it('should use 7-day retention when specified', async () => {
      const now = 1700000000000;
      await addToTrash('photo-2', 7, now);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[2]).toBe(now + 7 * MS_PER_DAY);
    });

    it('should default to 30-day retention', async () => {
      const now = 1700000000000;
      await addToTrash('photo-3', undefined, now);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[2]).toBe(now + 30 * MS_PER_DAY);
    });
  });

  describe('removeFromTrash', () => {
    it('should delete by photo_id', async () => {
      await removeFromTrash('photo-1');

      expect(mockRunAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('DELETE FROM trash WHERE photo_id = ?');
      expect(params).toEqual(['photo-1']);
    });
  });

  describe('restorePhoto', () => {
    it('should remove from trash and delete swipe record by photoId', async () => {
      await restorePhoto('photo-1');

      // removeFromTrash call
      expect(mockRunAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('DELETE FROM trash WHERE photo_id = ?');
      expect(params).toEqual(['photo-1']);

      // deleteSwipeRecordByPhotoId call
      expect(mockDeleteSwipeRecordByPhotoId).toHaveBeenCalledTimes(1);
      expect(mockDeleteSwipeRecordByPhotoId).toHaveBeenCalledWith('photo-1');
    });
  });

  describe('getTrashedPhotos', () => {
    it('should query all trash entries ordered by trashed_at DESC', async () => {
      mockGetAllAsync.mockResolvedValueOnce([]);
      await getTrashedPhotos(1700000000000);

      expect(mockGetAllAsync).toHaveBeenCalledTimes(1);
      const [sql] = mockGetAllAsync.mock.calls[0];
      expect(sql).toContain('SELECT photo_id, trashed_at, expires_at FROM trash');
      expect(sql).toContain('ORDER BY trashed_at DESC');
    });

    it('should return empty array when no trashed photos', async () => {
      mockGetAllAsync.mockResolvedValueOnce([]);
      const result = await getTrashedPhotos();
      expect(result).toEqual([]);
    });

    it('should map rows to TrashedPhoto objects with daysRemaining', async () => {
      const now = MS_PER_DAY * 10;
      mockGetAllAsync.mockResolvedValueOnce([
        { photo_id: 'p1', trashed_at: MS_PER_DAY * 5, expires_at: MS_PER_DAY * 35 },
        { photo_id: 'p2', trashed_at: MS_PER_DAY * 8, expires_at: MS_PER_DAY * 9 },
      ]);

      const result = await getTrashedPhotos(now);

      expect(result).toHaveLength(2);
      expect(result[0].photoId).toBe('p1');
      expect(result[0].daysRemaining).toBe(25);
      expect(result[1].photoId).toBe('p2');
      expect(result[1].daysRemaining).toBe(0);
    });
  });

  describe('purgeExpired', () => {
    it('should delete entries where expires_at <= now', async () => {
      const now = 1700000000000;
      mockRunAsync.mockResolvedValueOnce({ changes: 3 });

      const count = await purgeExpired(now);

      expect(mockRunAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('DELETE FROM trash WHERE expires_at <= ?');
      expect(params).toEqual([now]);
      expect(count).toBe(3);
    });

    it('should return 0 when nothing is expired', async () => {
      mockRunAsync.mockResolvedValueOnce({ changes: 0 });
      const count = await purgeExpired(1700000000000);
      expect(count).toBe(0);
    });
  });

  describe('permanentlyDelete', () => {
    it('should delete each photo via MediaLibrary and remove from trash', async () => {
      const result = await permanentlyDelete(['p1', 'p2']);

      expect(MediaLibrary.deleteAssetsAsync).toHaveBeenCalledTimes(2);
      expect(MediaLibrary.deleteAssetsAsync).toHaveBeenCalledWith(['p1']);
      expect(MediaLibrary.deleteAssetsAsync).toHaveBeenCalledWith(['p2']);
      // removeFromTrash calls
      expect(mockRunAsync).toHaveBeenCalledTimes(2);
      expect(result.succeeded).toEqual(['p1', 'p2']);
      expect(result.failed).toEqual([]);
    });

    it('should capture failures and continue with remaining photos', async () => {
      (MediaLibrary.deleteAssetsAsync as jest.Mock)
        .mockResolvedValueOnce(true)
        .mockRejectedValueOnce(new Error('Permission denied'))
        .mockResolvedValueOnce(true);

      const result = await permanentlyDelete(['p1', 'p2', 'p3']);

      expect(result.succeeded).toEqual(['p1', 'p3']);
      expect(result.failed).toEqual([
        { photoId: 'p2', error: 'Permission denied' },
      ]);
    });

    it('should return empty arrays for empty input', async () => {
      const result = await permanentlyDelete([]);
      expect(result.succeeded).toEqual([]);
      expect(result.failed).toEqual([]);
    });
  });
});
