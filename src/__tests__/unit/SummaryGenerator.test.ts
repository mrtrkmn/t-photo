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

import type { PhotoItem, SummaryResult } from '../../types';
import { generateSummary, getSummary } from '../../services/SummaryGenerator';
import * as MLKitBridge from '../../ml/MLKitBridge';
import * as SummaryBuilder from '../../ml/SummaryBuilder';
import { initDatabase, closeDatabase } from '../../persistence/database';

const mockAnalyzeImage = jest.spyOn(MLKitBridge, 'analyzeImage');

const basePhoto: PhotoItem = {
  id: 'photo-1',
  uri: 'file:///photo1.jpg',
  thumbnailUri: 'file:///thumb1.jpg',
  dateTaken: new Date(2024, 5, 15, 14, 0),
  width: 1920,
  height: 1080,
  filePath: '/photos/photo1.jpg',
  fileSize: 2048000,
  mimeType: 'image/jpeg',
  location: { latitude: 34.0, longitude: -118.0 },
};

describe('SummaryGenerator', () => {
  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
  });

  describe('generateSummary', () => {
    it('runs ML analysis and builds an ML-sourced summary', async () => {
      mockAnalyzeImage.mockResolvedValue({ labels: ['Beach', 'Sunset'], faceCount: 2 });

      const result = await generateSummary(basePhoto);

      expect(mockAnalyzeImage).toHaveBeenCalledWith(basePhoto.uri);
      expect(result.photoId).toBe('photo-1');
      expect(result.source).toBe('ml');
      expect(result.summary).toContain('2 people');
    });

    it('persists the summary via SummaryRepository', async () => {
      mockAnalyzeImage.mockResolvedValue({ labels: ['Dog'], faceCount: 0 });

      await generateSummary(basePhoto);

      expect(mockRunAsync).toHaveBeenCalled();
      const insertCall = mockRunAsync.mock.calls.find(
        (call: any[]) => typeof call[0] === 'string' && call[0].includes('INSERT OR REPLACE INTO summaries'),
      );
      expect(insertCall).toBeDefined();
    });

    it('falls back to metadata-only when ML analysis throws', async () => {
      mockAnalyzeImage.mockRejectedValue(new Error('ML Kit unavailable'));

      const result = await generateSummary(basePhoto);

      expect(result.source).toBe('metadata_only');
      expect(result.photoId).toBe('photo-1');
      expect(result.summary).toContain('Photo taken');
    });

    it('falls back to metadata-only when ML returns no labels and no faces', async () => {
      mockAnalyzeImage.mockResolvedValue({ labels: [], faceCount: 0 });

      const result = await generateSummary(basePhoto);

      expect(result.source).toBe('metadata_only');
    });

    it('still returns result when DB persist fails', async () => {
      mockAnalyzeImage.mockResolvedValue({ labels: ['Park'], faceCount: 1 });
      mockRunAsync.mockRejectedValueOnce(new Error('DB write failed'));

      const result = await generateSummary(basePhoto);

      expect(result.photoId).toBe('photo-1');
      expect(result.source).toBe('ml');
    });

    it('handles photo with no metadata gracefully', async () => {
      const noMetaPhoto: PhotoItem = {
        ...basePhoto,
        dateTaken: null,
        location: null,
      };
      mockAnalyzeImage.mockResolvedValue({ labels: [], faceCount: 0 });

      const result = await generateSummary(noMetaPhoto);

      expect(result.summary).toBe('Photo from your library');
      expect(result.source).toBe('metadata_only');
    });

    it('passes correct metadata to SummaryBuilder', async () => {
      const buildSpy = jest.spyOn(SummaryBuilder, 'buildSummary');
      mockAnalyzeImage.mockResolvedValue({ labels: ['Cat'], faceCount: 1 });

      await generateSummary(basePhoto);

      expect(buildSpy).toHaveBeenCalledWith({
        photoId: basePhoto.id,
        labels: ['Cat'],
        faceCount: 1,
        dateTaken: basePhoto.dateTaken,
        location: basePhoto.location,
      });
      buildSpy.mockRestore();
    });
  });

  describe('getSummary', () => {
    it('returns mapped SummaryResult when row exists', async () => {
      mockGetFirstAsync.mockResolvedValueOnce({
        photo_id: 'photo-1',
        summary: '2 people at the beach',
        labels: '["Beach"]',
        face_count: 2,
        source: 'ml',
        generated_at: 1718460000000,
      });

      const result = await getSummary('photo-1');

      expect(mockGetFirstAsync).toHaveBeenCalled();
      expect(result).not.toBeNull();
      expect(result!.photoId).toBe('photo-1');
      expect(result!.summary).toBe('2 people at the beach');
      expect(result!.labels).toEqual(['Beach']);
      expect(result!.faceCount).toBe(2);
      expect(result!.source).toBe('ml');
    });

    it('returns null when no summary exists', async () => {
      mockGetFirstAsync.mockResolvedValueOnce(null);

      const result = await getSummary('nonexistent');

      expect(result).toBeNull();
    });
  });
});
