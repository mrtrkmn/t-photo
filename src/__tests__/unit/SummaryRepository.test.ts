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
  saveSummary,
  getSummary,
  deleteSummary,
} from '../../persistence/SummaryRepository';
import type { SummaryResult } from '../../types';

describe('SummaryRepository', () => {
  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
  });

  const makeSummary = (overrides?: Partial<SummaryResult>): SummaryResult => ({
    photoId: 'photo-1',
    summary: '2 people at the beach during sunset',
    labels: ['beach', 'sunset', 'people'],
    faceCount: 2,
    source: 'ml',
    generatedAt: new Date(1700000000000),
    ...overrides,
  });

  describe('saveSummary', () => {
    it('should insert with INSERT OR REPLACE and correct parameters', async () => {
      const result = makeSummary();
      await saveSummary(result);

      expect(mockRunAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('INSERT OR REPLACE INTO summaries');
      expect(params).toEqual([
        'photo-1',
        '2 people at the beach during sunset',
        JSON.stringify(['beach', 'sunset', 'people']),
        2,
        'ml',
        1700000000000,
      ]);
    });

    it('should store generatedAt as epoch milliseconds', async () => {
      const result = makeSummary({ generatedAt: new Date(1609459200000) });
      await saveSummary(result);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[5]).toBe(1609459200000);
    });

    it('should serialize labels as JSON array', async () => {
      const result = makeSummary({ labels: ['dog', 'park'] });
      await saveSummary(result);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[2]).toBe('["dog","park"]');
    });

    it('should handle empty labels array', async () => {
      const result = makeSummary({ labels: [] });
      await saveSummary(result);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[2]).toBe('[]');
    });

    it('should handle metadata_only source', async () => {
      const result = makeSummary({ source: 'metadata_only' });
      await saveSummary(result);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[4]).toBe('metadata_only');
    });

    it('should handle zero faceCount', async () => {
      const result = makeSummary({ faceCount: 0 });
      await saveSummary(result);

      const params = mockRunAsync.mock.calls[0][1];
      expect(params[3]).toBe(0);
    });
  });

  describe('getSummary', () => {
    it('should query by photo_id', async () => {
      mockGetFirstAsync.mockResolvedValueOnce(null);
      await getSummary('photo-1');

      expect(mockGetFirstAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockGetFirstAsync.mock.calls[0];
      expect(sql).toContain('WHERE photo_id = ?');
      expect(params).toEqual(['photo-1']);
    });

    it('should return null when no summary exists', async () => {
      mockGetFirstAsync.mockResolvedValueOnce(null);
      const result = await getSummary('nonexistent');
      expect(result).toBeNull();
    });

    it('should map a database row to a SummaryResult', async () => {
      mockGetFirstAsync.mockResolvedValueOnce({
        photo_id: 'photo-2',
        summary: 'Dog playing in a park',
        labels: '["dog","park","grass"]',
        face_count: 0,
        source: 'ml',
        generated_at: 1700000000000,
      });

      const result = await getSummary('photo-2');

      expect(result).toEqual({
        photoId: 'photo-2',
        summary: 'Dog playing in a park',
        labels: ['dog', 'park', 'grass'],
        faceCount: 0,
        source: 'ml',
        generatedAt: new Date(1700000000000),
      });
    });

    it('should parse labels JSON back to array', async () => {
      mockGetFirstAsync.mockResolvedValueOnce({
        photo_id: 'photo-3',
        summary: 'Photo taken outdoors on March 5, 2024',
        labels: '[]',
        face_count: 0,
        source: 'metadata_only',
        generated_at: 1700000000000,
      });

      const result = await getSummary('photo-3');
      expect(result!.labels).toEqual([]);
      expect(result!.source).toBe('metadata_only');
    });

    it('should convert generated_at to Date object', async () => {
      mockGetFirstAsync.mockResolvedValueOnce({
        photo_id: 'photo-4',
        summary: 'A sunset',
        labels: '["sunset"]',
        face_count: 0,
        source: 'ml',
        generated_at: 1609459200000,
      });

      const result = await getSummary('photo-4');
      expect(result!.generatedAt).toEqual(new Date(1609459200000));
    });
  });

  describe('deleteSummary', () => {
    it('should delete by photo_id with correct SQL', async () => {
      await deleteSummary('photo-1');

      expect(mockRunAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('DELETE FROM summaries WHERE photo_id = ?');
      expect(params).toEqual(['photo-1']);
    });
  });
});
