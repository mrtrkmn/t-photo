const mockRunAsync = jest.fn().mockResolvedValue({ changes: 1 });
const mockGetAllAsync = jest.fn().mockResolvedValue([]);
const mockGetFirstAsync = jest.fn().mockResolvedValue(null);
const mockDb = {
  runAsync: mockRunAsync,
  getAllAsync: mockGetAllAsync,
  getFirstAsync: mockGetFirstAsync,
  execAsync: jest.fn().mockResolvedValue(undefined),
  closeAsync: jest.fn().mockResolvedValue(undefined),
};

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue(mockDb),
}));

import { initDatabase, closeDatabase } from '../../persistence/database';
import {
  saveSwipeAction,
  getSwipeHistory,
  getSwipeByPhotoId,
  deleteSwipeRecord,
  deleteSwipeRecordByPhotoId,
} from '../../persistence/SwipeRepository';
import type { SwipeRecord } from '../../types';

describe('SwipeRepository', () => {
  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
  });

  const makeRecord = (overrides?: Partial<SwipeRecord>): SwipeRecord => ({
    id: 'rec-1',
    photoId: 'photo-1',
    action: 'kept',
    timestamp: new Date(1700000000000),
    sessionId: 'session-1',
    ...overrides,
  });

  describe('saveSwipeAction', () => {
    it('should insert a record with correct SQL and parameters', async () => {
      const record = makeRecord();
      await saveSwipeAction(record);

      expect(mockRunAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('INSERT INTO swipe_records');
      expect(params).toEqual([
        'rec-1',
        'photo-1',
        'kept',
        1700000000000,
        'session-1',
      ]);
    });

    it('should store timestamp as epoch milliseconds', async () => {
      const ts = new Date(1609459200000); // 2021-01-01T00:00:00Z
      const record = makeRecord({ timestamp: ts });
      await saveSwipeAction(record);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[3]).toBe(1609459200000);
    });

    it('should handle trashed action', async () => {
      const record = makeRecord({ action: 'trashed' });
      await saveSwipeAction(record);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[2]).toBe('trashed');
    });
  });

  describe('getSwipeHistory', () => {
    it('should query by session_id and order by timestamp ASC', async () => {
      mockGetAllAsync.mockResolvedValueOnce([]);
      await getSwipeHistory('session-1');

      expect(mockGetAllAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockGetAllAsync.mock.calls[0];
      expect(sql).toContain('WHERE session_id = ?');
      expect(sql).toContain('ORDER BY timestamp ASC');
      expect(params).toEqual(['session-1']);
    });

    it('should return an empty array when no records exist', async () => {
      mockGetAllAsync.mockResolvedValueOnce([]);
      const result = await getSwipeHistory('session-empty');
      expect(result).toEqual([]);
    });

    it('should map database rows to SwipeRecord objects', async () => {
      mockGetAllAsync.mockResolvedValueOnce([
        { id: 'r1', photo_id: 'p1', action: 'kept', timestamp: 1700000000000, session_id: 's1' },
        { id: 'r2', photo_id: 'p2', action: 'trashed', timestamp: 1700000001000, session_id: 's1' },
      ]);

      const result = await getSwipeHistory('s1');

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        id: 'r1',
        photoId: 'p1',
        action: 'kept',
        timestamp: new Date(1700000000000),
        sessionId: 's1',
      });
      expect(result[1]).toEqual({
        id: 'r2',
        photoId: 'p2',
        action: 'trashed',
        timestamp: new Date(1700000001000),
        sessionId: 's1',
      });
    });
  });

  describe('getSwipeByPhotoId', () => {
    it('should query by photo_id', async () => {
      mockGetFirstAsync.mockResolvedValueOnce(null);
      await getSwipeByPhotoId('photo-1');

      expect(mockGetFirstAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockGetFirstAsync.mock.calls[0];
      expect(sql).toContain('WHERE photo_id = ?');
      expect(params).toEqual(['photo-1']);
    });

    it('should return null when no record exists', async () => {
      mockGetFirstAsync.mockResolvedValueOnce(null);
      const result = await getSwipeByPhotoId('nonexistent');
      expect(result).toBeNull();
    });

    it('should return a mapped SwipeRecord when found', async () => {
      mockGetFirstAsync.mockResolvedValueOnce({
        id: 'r1',
        photo_id: 'p1',
        action: 'trashed',
        timestamp: 1700000000000,
        session_id: 's1',
      });

      const result = await getSwipeByPhotoId('p1');

      expect(result).toEqual({
        id: 'r1',
        photoId: 'p1',
        action: 'trashed',
        timestamp: new Date(1700000000000),
        sessionId: 's1',
      });
    });
  });

  describe('deleteSwipeRecord', () => {
    it('should delete by id with correct SQL', async () => {
      await deleteSwipeRecord('rec-1');

      expect(mockRunAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('DELETE FROM swipe_records WHERE id = ?');
      expect(params).toEqual(['rec-1']);
    });
  });

  describe('deleteSwipeRecordByPhotoId', () => {
    it('should delete by photo_id with correct SQL', async () => {
      await deleteSwipeRecordByPhotoId('photo-1');

      expect(mockRunAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('DELETE FROM swipe_records WHERE photo_id = ?');
      expect(params).toEqual(['photo-1']);
    });
  });
});
