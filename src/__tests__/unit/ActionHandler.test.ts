const mockRunAsync = jest.fn().mockResolvedValue({ changes: 1 });
const mockGetFirstAsync = jest.fn().mockResolvedValue(null);
const mockDb = {
  runAsync: mockRunAsync,
  getFirstAsync: mockGetFirstAsync,
  execAsync: jest.fn().mockResolvedValue(undefined),
  closeAsync: jest.fn().mockResolvedValue(undefined),
};

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue(mockDb),
}));

import { initDatabase, closeDatabase } from '../../persistence/database';
import {
  processSwipe,
  getLastAction,
  clearLastAction,
  generateUUID,
} from '../../services/ActionHandler';

describe('ActionHandler', () => {
  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
    clearLastAction();
  });

  describe('generateUUID', () => {
    it('should return a string matching UUID v4 format', () => {
      const uuid = generateUUID();
      expect(uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    });

    it('should generate unique values', () => {
      const ids = new Set(Array.from({ length: 50 }, () => generateUUID()));
      expect(ids.size).toBe(50);
    });
  });

  describe('processSwipe', () => {
    it('should insert a swipe record into the database', async () => {
      await processSwipe('photo-1', 'kept', 'session-1');

      expect(mockRunAsync).toHaveBeenCalledTimes(2);

      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('INSERT INTO swipe_records');
      expect(params[1]).toBe('photo-1');
      expect(params[2]).toBe('kept');
      expect(params[4]).toBe('session-1');
    });

    it('should advance session index and increment kept_count for kept action', async () => {
      await processSwipe('photo-1', 'kept', 'session-1');

      const [sql, params] = mockRunAsync.mock.calls[1];
      expect(sql).toContain('current_photo_index = current_photo_index + 1');
      expect(sql).toContain('kept_count = kept_count + 1');
      expect(params[0]).toBe('session-1');
    });

    it('should advance session index and increment trashed_count for trashed action', async () => {
      await processSwipe('photo-2', 'trashed', 'session-1');

      const [sql, params] = mockRunAsync.mock.calls[1];
      expect(sql).toContain('current_photo_index = current_photo_index + 1');
      expect(sql).toContain('trashed_count = trashed_count + 1');
      expect(params[0]).toBe('session-1');
    });

    it('should return a valid SwipeRecord', async () => {
      const record = await processSwipe('photo-1', 'kept', 'session-1');

      expect(record.photoId).toBe('photo-1');
      expect(record.action).toBe('kept');
      expect(record.sessionId).toBe('session-1');
      expect(record.timestamp).toBeInstanceOf(Date);
      expect(record.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    });

    it('should store the record as the last action', async () => {
      expect(getLastAction()).toBeNull();

      const record = await processSwipe('photo-1', 'trashed', 'session-1');

      expect(getLastAction()).toBe(record);
    });

    it('should overwrite the last action on subsequent swipes', async () => {
      await processSwipe('photo-1', 'kept', 'session-1');
      const second = await processSwipe('photo-2', 'trashed', 'session-1');

      expect(getLastAction()).toBe(second);
    });

    it('should store the timestamp as epoch milliseconds in the DB', async () => {
      const before = Date.now();
      await processSwipe('photo-1', 'kept', 'session-1');
      const after = Date.now();

      const storedTimestamp = mockRunAsync.mock.calls[0][1][3] as number;
      expect(storedTimestamp).toBeGreaterThanOrEqual(before);
      expect(storedTimestamp).toBeLessThanOrEqual(after);
    });
  });

  describe('getLastAction', () => {
    it('should return null when no swipe has been processed', () => {
      expect(getLastAction()).toBeNull();
    });
  });

  describe('clearLastAction', () => {
    it('should reset the last action to null', async () => {
      await processSwipe('photo-1', 'kept', 'session-1');
      expect(getLastAction()).not.toBeNull();

      clearLastAction();
      expect(getLastAction()).toBeNull();
    });
  });
});
