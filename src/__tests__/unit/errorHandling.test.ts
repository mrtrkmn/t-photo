/**
 * Unit tests for error handling:
 * 1. ML timeout fallback: SummaryGenerator falls back to metadata-only when ML times out (>5s)
 * 2. SQLite write failure: SummaryGenerator still returns result, ActionHandler doesn't crash
 * 3. Partial deletion failure reporting: TrashManager.permanentlyDelete reports which succeeded/failed
 * 4. Permission revocation detection: PermissionManager detects revoked permission
 *
 * Validates: Requirements 7.6, 8.3, 9.6, 1.4
 */

// ── Mock setup (must come before imports) ──────────────────────────────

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

jest.mock('expo-media-library', () => {
  const PermissionStatus = {
    GRANTED: 'granted',
    DENIED: 'denied',
    UNDETERMINED: 'undetermined',
  };
  return {
    PermissionStatus,
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
    deleteAssetsAsync: jest.fn().mockResolvedValue(true),
  };
});

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

jest.mock('expo-linking', () => ({
  openURL: jest.fn(),
  openSettings: jest.fn(),
}));

const mockDeleteSwipeRecordByPhotoId = jest.fn().mockResolvedValue(undefined);
jest.mock('../../persistence/SwipeRepository', () => ({
  deleteSwipeRecordByPhotoId: (...args: unknown[]) => mockDeleteSwipeRecordByPhotoId(...args),
}));

import * as MediaLibrary from 'expo-media-library';
import { initDatabase, closeDatabase } from '../../persistence/database';
import { generateSummary } from '../../services/SummaryGenerator';
import * as MLKitBridge from '../../ml/MLKitBridge';
import { processSwipe, clearLastAction } from '../../services/ActionHandler';
import { permanentlyDelete } from '../../services/TrashManager';
import { checkPhotoPermission } from '../../services/PermissionManager';
import type { PhotoItem } from '../../types';

// ── Helpers ────────────────────────────────────────────────────────────

const basePhoto: PhotoItem = {
  id: 'photo-err-1',
  uri: 'file:///photos/err1.jpg',
  thumbnailUri: 'file:///thumbs/err1.jpg',
  dateTaken: new Date(2024, 2, 5, 14, 30),
  width: 1920,
  height: 1080,
  filePath: '/photos/err1.jpg',
  fileSize: 2048000,
  mimeType: 'image/jpeg',
  location: { latitude: 34.0, longitude: -118.0 },
};

// ── Tests ──────────────────────────────────────────────────────────────

describe('Error Handling', () => {
  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
    clearLastAction();
  });

  // ─── 1. ML timeout fallback ─────────────────────────────────────────

  describe('ML timeout fallback', () => {
    it('falls back to metadata-only when analyzeImage returns empty (timeout fallback result)', async () => {
      // When ML Kit times out, withTimeout resolves with fallback values ([] and 0),
      // so analyzeImage returns { labels: [], faceCount: 0 }
      const mockAnalyzeImage = jest.spyOn(MLKitBridge, 'analyzeImage');
      mockAnalyzeImage.mockResolvedValue({ labels: [], faceCount: 0 });

      const result = await generateSummary(basePhoto);

      expect(result.photoId).toBe('photo-err-1');
      expect(result.source).toBe('metadata_only');
      expect(result.summary).toContain('Photo taken');
    });

    it('falls back to metadata-only when ML analysis throws (simulating timeout error)', async () => {
      const mockAnalyzeImage = jest.spyOn(MLKitBridge, 'analyzeImage');
      mockAnalyzeImage.mockRejectedValue(new Error('ML Kit timeout'));

      const result = await generateSummary(basePhoto);

      expect(result.source).toBe('metadata_only');
      expect(result.labels).toEqual([]);
      expect(result.faceCount).toBe(0);
      expect(result.summary).toBeTruthy();
    });

    it('withTimeout resolves to fallback when promise exceeds timeout', async () => {
      jest.useFakeTimers();
      const neverResolves = new Promise<string[]>(() => {});
      const promise = MLKitBridge.withTimeout(neverResolves, MLKitBridge.ML_TIMEOUT_MS, []);
      jest.advanceTimersByTime(MLKitBridge.ML_TIMEOUT_MS);
      const result = await promise;
      expect(result).toEqual([]);
      jest.useRealTimers();
    });

    it('generates fallback summary with date info when ML is unavailable', async () => {
      const mockAnalyzeImage = jest.spyOn(MLKitBridge, 'analyzeImage');
      mockAnalyzeImage.mockRejectedValue(new Error('Model load failure'));

      const result = await generateSummary(basePhoto);

      expect(result.source).toBe('metadata_only');
      expect(result.summary).toContain('Photo taken');
      expect(result.summary).toContain('Mar 5, 2024');
    });
  });

  // ─── 2. SQLite write failure ────────────────────────────────────────

  describe('SQLite write failure', () => {
    it('SummaryGenerator still returns result when DB persist fails', async () => {
      const mockAnalyzeImage = jest.spyOn(MLKitBridge, 'analyzeImage');
      mockAnalyzeImage.mockResolvedValue({ labels: ['Beach', 'Sunset'], faceCount: 1 });
      // Make the DB write fail
      mockRunAsync.mockRejectedValueOnce(new Error('SQLITE_FULL: database or disk is full'));

      const result = await generateSummary(basePhoto);

      expect(result.photoId).toBe('photo-err-1');
      expect(result.source).toBe('ml');
      expect(result.summary).toBeTruthy();
      expect(result.labels).toEqual(['Beach', 'Sunset']);
    });

    it('SummaryGenerator returns metadata-only result when both ML and DB fail', async () => {
      const mockAnalyzeImage = jest.spyOn(MLKitBridge, 'analyzeImage');
      mockAnalyzeImage.mockRejectedValue(new Error('ML Kit unavailable'));
      mockRunAsync.mockRejectedValueOnce(new Error('DB write failed'));

      const result = await generateSummary(basePhoto);

      expect(result.photoId).toBe('photo-err-1');
      expect(result.source).toBe('metadata_only');
      expect(result.summary).toBeTruthy();
    });

    it('ActionHandler processSwipe propagates DB error', async () => {
      mockRunAsync.mockRejectedValueOnce(new Error('SQLITE_BUSY'));

      await expect(processSwipe('photo-1', 'kept', 'session-1')).rejects.toThrow('SQLITE_BUSY');
    });
  });

  // ─── 3. Partial deletion failure reporting ──────────────────────────

  describe('Partial deletion failure reporting', () => {
    it('reports which photos succeeded and which failed', async () => {
      (MediaLibrary.deleteAssetsAsync as jest.Mock)
        .mockResolvedValueOnce(true)   // p1 succeeds
        .mockRejectedValueOnce(new Error('Permission denied'))  // p2 fails
        .mockResolvedValueOnce(true);  // p3 succeeds

      const result = await permanentlyDelete(['p1', 'p2', 'p3']);

      expect(result.succeeded).toEqual(['p1', 'p3']);
      expect(result.failed).toHaveLength(1);
      expect(result.failed[0].photoId).toBe('p2');
      expect(result.failed[0].error).toBe('Permission denied');
    });

    it('reports all failures when every deletion fails', async () => {
      (MediaLibrary.deleteAssetsAsync as jest.Mock)
        .mockRejectedValueOnce(new Error('File not found'))
        .mockRejectedValueOnce(new Error('Permission denied'));

      const result = await permanentlyDelete(['p1', 'p2']);

      expect(result.succeeded).toEqual([]);
      expect(result.failed).toHaveLength(2);
      expect(result.failed[0]).toEqual({ photoId: 'p1', error: 'File not found' });
      expect(result.failed[1]).toEqual({ photoId: 'p2', error: 'Permission denied' });
    });

    it('reports all successes when no deletion fails', async () => {
      (MediaLibrary.deleteAssetsAsync as jest.Mock)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(true);

      const result = await permanentlyDelete(['p1', 'p2']);

      expect(result.succeeded).toEqual(['p1', 'p2']);
      expect(result.failed).toEqual([]);
    });

    it('handles non-Error thrown values in failure reporting', async () => {
      (MediaLibrary.deleteAssetsAsync as jest.Mock)
        .mockRejectedValueOnce('string error');

      const result = await permanentlyDelete(['p1']);

      expect(result.failed).toHaveLength(1);
      expect(result.failed[0].photoId).toBe('p1');
      expect(result.failed[0].error).toBe('string error');
    });

    it('failed photos remain in trash (removeFromTrash not called for failures)', async () => {
      (MediaLibrary.deleteAssetsAsync as jest.Mock)
        .mockResolvedValueOnce(true)
        .mockRejectedValueOnce(new Error('Denied'));

      await permanentlyDelete(['p1', 'p2']);

      // removeFromTrash is called only for p1 (succeeded)
      const deleteTrashCalls = mockRunAsync.mock.calls.filter(
        (call: any[]) => typeof call[0] === 'string' && call[0].includes('DELETE FROM trash'),
      );
      expect(deleteTrashCalls).toHaveLength(1);
      expect(deleteTrashCalls[0][1]).toEqual(['p1']);
    });
  });

  // ─── 4. Permission revocation detection ─────────────────────────────

  describe('Permission revocation detection', () => {
    it('detects revoked permission (was granted, now denied with canAskAgain=false)', async () => {
      (MediaLibrary.getPermissionsAsync as jest.Mock).mockResolvedValue({
        status: 'denied',
        canAskAgain: false,
        granted: false,
        expires: 'never',
        accessPrivileges: 'none',
      });

      const result = await checkPhotoPermission();
      expect(result).toBe('blocked');
    });

    it('detects denied permission that can still be re-requested', async () => {
      (MediaLibrary.getPermissionsAsync as jest.Mock).mockResolvedValue({
        status: 'denied',
        canAskAgain: true,
        granted: false,
        expires: 'never',
        accessPrivileges: 'none',
      });

      const result = await checkPhotoPermission();
      expect(result).toBe('denied');
    });

    it('returns granted when permission is still active', async () => {
      (MediaLibrary.getPermissionsAsync as jest.Mock).mockResolvedValue({
        status: 'granted',
        canAskAgain: true,
        granted: true,
        expires: 'never',
        accessPrivileges: 'all',
      });

      const result = await checkPhotoPermission();
      expect(result).toBe('granted');
    });

    it('detects limited access on iOS', async () => {
      (MediaLibrary.getPermissionsAsync as jest.Mock).mockResolvedValue({
        status: 'granted',
        canAskAgain: true,
        granted: true,
        expires: 'never',
        accessPrivileges: 'limited',
      });

      const result = await checkPhotoPermission();
      expect(result).toBe('limited');
    });
  });
});
