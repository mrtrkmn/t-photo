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
  createSession,
  saveSessionState,
  getLastSession,
  markSessionComplete,
} from '../../persistence/SessionRepository';
import type { ReviewSession } from '../../types';

describe('SessionRepository', () => {
  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
  });

  const makeSession = (overrides?: Partial<ReviewSession>): ReviewSession => ({
    id: 'session-1',
    startedAt: new Date(1700000000000),
    completedAt: null,
    currentPhotoIndex: 0,
    totalPhotos: 100,
    keptCount: 0,
    trashedCount: 0,
    sortOrder: 'newest_first',
    ...overrides,
  });

  describe('createSession', () => {
    it('should insert a session with correct SQL and parameters', async () => {
      const session = makeSession();
      await createSession(session);

      expect(mockRunAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('INSERT INTO sessions');
      expect(params).toEqual([
        'session-1',
        1700000000000,
        null,
        0,
        100,
        0,
        0,
        'newest_first',
      ]);
    });

    it('should store startedAt as epoch milliseconds', async () => {
      const session = makeSession({ startedAt: new Date(1609459200000) });
      await createSession(session);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[1]).toBe(1609459200000);
    });

    it('should store completedAt as epoch milliseconds when provided', async () => {
      const session = makeSession({ completedAt: new Date(1700001000000) });
      await createSession(session);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[2]).toBe(1700001000000);
    });

    it('should store completedAt as null when session is incomplete', async () => {
      const session = makeSession({ completedAt: null });
      await createSession(session);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[2]).toBeNull();
    });

    it('should handle oldest_first sort order', async () => {
      const session = makeSession({ sortOrder: 'oldest_first' });
      await createSession(session);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[7]).toBe('oldest_first');
    });
  });

  describe('saveSessionState', () => {
    it('should update currentPhotoIndex, keptCount, and trashedCount', async () => {
      const session = makeSession({
        currentPhotoIndex: 15,
        keptCount: 10,
        trashedCount: 5,
      });
      await saveSessionState(session);

      expect(mockRunAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('UPDATE sessions SET');
      expect(sql).toContain('current_photo_index = ?');
      expect(sql).toContain('kept_count = ?');
      expect(sql).toContain('trashed_count = ?');
      expect(sql).toContain('WHERE id = ?');
      expect(params).toEqual([15, 10, 5, 'session-1']);
    });

    it('should use the session id for the WHERE clause', async () => {
      const session = makeSession({ id: 'session-xyz' });
      await saveSessionState(session);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[3]).toBe('session-xyz');
    });
  });

  describe('getLastSession', () => {
    it('should query for incomplete sessions ordered by started_at DESC', async () => {
      mockGetFirstAsync.mockResolvedValueOnce(null);
      await getLastSession();

      expect(mockGetFirstAsync).toHaveBeenCalledTimes(1);
      const sql = mockGetFirstAsync.mock.calls[0][0] as string;
      expect(sql).toContain('WHERE completed_at IS NULL');
      expect(sql).toContain('ORDER BY started_at DESC');
      expect(sql).toContain('LIMIT 1');
    });

    it('should return null when no incomplete session exists', async () => {
      mockGetFirstAsync.mockResolvedValueOnce(null);
      const result = await getLastSession();
      expect(result).toBeNull();
    });

    it('should map a database row to a ReviewSession', async () => {
      mockGetFirstAsync.mockResolvedValueOnce({
        id: 'session-2',
        started_at: 1700000000000,
        completed_at: null,
        current_photo_index: 25,
        total_photos: 200,
        kept_count: 15,
        trashed_count: 10,
        sort_order: 'oldest_first',
      });

      const result = await getLastSession();

      expect(result).toEqual({
        id: 'session-2',
        startedAt: new Date(1700000000000),
        completedAt: null,
        currentPhotoIndex: 25,
        totalPhotos: 200,
        keptCount: 15,
        trashedCount: 10,
        sortOrder: 'oldest_first',
      });
    });

    it('should map completedAt to Date when present in row', async () => {
      mockGetFirstAsync.mockResolvedValueOnce({
        id: 'session-3',
        started_at: 1700000000000,
        completed_at: 1700005000000,
        current_photo_index: 50,
        total_photos: 50,
        kept_count: 30,
        trashed_count: 20,
        sort_order: 'newest_first',
      });

      const result = await getLastSession();

      expect(result).not.toBeNull();
      expect(result!.completedAt).toEqual(new Date(1700005000000));
    });
  });

  describe('markSessionComplete', () => {
    it('should update completedAt with current timestamp', async () => {
      const now = 1700010000000;
      jest.spyOn(Date, 'now').mockReturnValue(now);

      await markSessionComplete('session-1');

      expect(mockRunAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('UPDATE sessions SET completed_at = ?');
      expect(sql).toContain('WHERE id = ?');
      expect(params).toEqual([now, 'session-1']);

      jest.restoreAllMocks();
    });

    it('should target the correct session by id', async () => {
      jest.spyOn(Date, 'now').mockReturnValue(1700010000000);

      await markSessionComplete('session-abc');

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[1]).toBe('session-abc');

      jest.restoreAllMocks();
    });
  });
});
