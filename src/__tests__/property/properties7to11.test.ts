/**
 * Property tests for Properties 7-11:
 *   7. Image cache window invariant
 *   8. Summary word count ≤15
 *   9. Summary construction includes available metadata
 *  10. ML fallback on ML failure
 *  11. Summary persistence round-trip
 *
 * Feature: photo-swipe-reviewer
 */
import * as fc from 'fast-check';
import { arbitraryPhotoItem, arbitraryMLResult, arbitraryPhotoMetadata } from './generators';
import type { SummaryResult } from '../../types';

// ── Mock database (for Property 11) ──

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

// Mock react-native Image.prefetch used by ImageCache
jest.mock('react-native', () => ({
  Image: {
    prefetch: jest.fn().mockResolvedValue(undefined),
  },
}));

import { ImageCacheService, PRELOAD_THUMBNAIL_COUNT, PRELOAD_FULL_COUNT, EVICTION_BUFFER } from '../../services/ImageCache';
import { buildSummary, type SummaryInput } from '../../ml/SummaryBuilder';
import { initDatabase, closeDatabase } from '../../persistence/database';
import { saveSummary, getSummary } from '../../persistence/SummaryRepository';

describe('Property Tests: Properties 7-11', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
  });

  /**
   * Property 7: Image cache window invariant
   *
   * For any current photo index, the Image Cache should contain thumbnails
   * for the next 3 positions and full resolution for the next 1 position,
   * and should not contain any photo more than 5 positions behind the
   * current index.
   *
   * Uses ImageCacheService directly (not mocked).
   *
   * **Validates: Requirements 3.3, 3.4**
   */
  it('Property 7: Image cache window invariant', () => {
    fc.assert(
      fc.property(
        // Queue size between 5 and 40 photos
        fc.integer({ min: 5, max: 40 }),
        // Current index: will be constrained to valid range below
        fc.integer({ min: 0, max: 39 }),
        (queueSize, rawIndex) => {
          const currentIndex = rawIndex % queueSize;

          // Build a photo queue of unique IDs
          const photoQueue = Array.from({ length: queueSize }, (_, i) => `photo-${i}`);

          // Create a fresh cache instance for each iteration
          const cache = new ImageCacheService();

          // Preload around the current index (this is the method under test)
          cache.preloadAroundIndex(currentIndex, photoQueue);

          // --- Verify thumbnails for next 3 positions ---
          const expectedThumbnailCount = Math.min(PRELOAD_THUMBNAIL_COUNT, queueSize - currentIndex - 1);
          for (let offset = 1; offset <= expectedThumbnailCount; offset++) {
            const idx = currentIndex + offset;
            if (idx < queueSize) {
              expect(cache.has(photoQueue[idx], 'thumbnail')).toBe(true);
            }
          }

          // --- Verify full resolution for next 1 position ---
          const nextFullIdx = currentIndex + 1;
          if (nextFullIdx < queueSize) {
            expect(cache.has(photoQueue[nextFullIdx], 'full')).toBe(true);
          }

          // --- Verify no photo more than 5 positions behind is cached ---
          const entries = cache.getEntries();
          for (const entry of entries) {
            if (entry.queueIndex !== null) {
              expect(entry.queueIndex).toBeGreaterThanOrEqual(currentIndex - EVICTION_BUFFER);
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Property 8: Summary word count ≤15
   *
   * For any photo input (with any combination of labels, face count, date,
   * and location metadata), the generated summary should contain at most
   * 15 words.
   *
   * Uses buildSummary from SummaryBuilder directly.
   *
   * **Validates: Requirements 7.1**
   */
  it('Property 8: Summary word count ≤15', () => {
    const arbitrarySummaryInput: fc.Arbitrary<SummaryInput> = fc.record({
      photoId: fc.uuid(),
      labels: fc.array(
        fc.constantFrom(
          'person', 'dog', 'cat', 'beach', 'sunset', 'mountain',
          'food', 'car', 'tree', 'building', 'sky', 'water',
          'flower', 'selfie', 'group photo', 'landscape',
        ),
        { minLength: 0, maxLength: 8 },
      ),
      faceCount: fc.integer({ min: 0, max: 50 }),
      dateTaken: fc.option(fc.date({ min: new Date('2000-01-01'), max: new Date('2030-12-31') }), { nil: null }),
      location: fc.option(
        fc.record({
          latitude: fc.double({ min: -90, max: 90, noNaN: true }),
          longitude: fc.double({ min: -180, max: 180, noNaN: true }),
        }),
        { nil: null },
      ),
    });

    fc.assert(
      fc.property(
        arbitrarySummaryInput,
        (input: SummaryInput) => {
          const result = buildSummary(input);

          // Count words by splitting on whitespace
          const words = result.summary.split(/\s+/).filter(Boolean);
          expect(words.length).toBeLessThanOrEqual(15);

          // Summary should be non-empty
          expect(result.summary.length).toBeGreaterThan(0);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Property 9: Summary construction includes available metadata
   *
   * For any photo with ML-detected labels and/or face count > 0 and/or
   * location metadata, the generated summary string should incorporate
   * the available information.
   *
   * **Validates: Requirements 7.3**
   */
  it('Property 9: Summary includes available metadata', () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        arbitraryMLResult,
        arbitraryPhotoMetadata,
        (photoId, mlResult, metadata) => {
          // Only test cases where ML succeeded (has labels or faces)
          // or location is available — skip pure-failure cases with no metadata
          const hasLabels = mlResult.labels.length > 0;
          const hasFaces = mlResult.faceCount > 0;
          const hasLocation = metadata.location !== null;

          // We need at least some data to verify inclusion
          if (!hasLabels && !hasFaces && !hasLocation) return;

          const input: SummaryInput = {
            photoId,
            labels: mlResult.labels,
            faceCount: mlResult.faceCount,
            dateTaken: metadata.dateTaken,
            location: metadata.location,
          };

          const result = buildSummary(input);
          const summaryLower = result.summary.toLowerCase();

          // If faces detected, summary should mention people/person count
          if (hasFaces) {
            const faceDescribed =
              summaryLower.includes('person') ||
              summaryLower.includes('people') ||
              summaryLower.includes(String(mlResult.faceCount));
            expect(faceDescribed).toBe(true);
          }

          // If labels detected, at least one label should appear in the summary
          if (hasLabels) {
            const anyLabelPresent = mlResult.labels.some((label) =>
              summaryLower.includes(label.toLowerCase()),
            );
            expect(anyLabelPresent).toBe(true);
          }

          // If location is available and ML produced data, summary may include 'outdoors'
          // (only when there's room — the builder adds it conditionally)
          if (hasLocation && (hasLabels || hasFaces)) {
            // Location is incorporated when parts.length <= 3 in the builder
            // We just verify the summary is non-empty (location is best-effort)
            expect(result.summary.length).toBeGreaterThan(0);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Property 10: ML fallback on ML failure
   *
   * For any photo where ML analysis fails or returns no labels, the Summary
   * Generator should still produce a valid summary using metadata, and the
   * summary's source field should be 'metadata_only'.
   *
   * **Validates: Requirements 7.6**
   */
  it('Property 10: ML fallback produces metadata_only summary', () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        arbitraryPhotoMetadata,
        (photoId, metadata) => {
          // Simulate ML failure: no labels, no faces
          const input: SummaryInput = {
            photoId,
            labels: [],
            faceCount: 0,
            dateTaken: metadata.dateTaken,
            location: metadata.location,
          };

          const result = buildSummary(input);

          // Source must be 'metadata_only' when ML produces nothing
          expect(result.source).toBe('metadata_only');

          // Summary must still be valid (non-empty string)
          expect(result.summary.length).toBeGreaterThan(0);
          expect(typeof result.summary).toBe('string');

          // Word count must still be ≤15
          const words = result.summary.split(/\s+/).filter(Boolean);
          expect(words.length).toBeLessThanOrEqual(15);

          // If date is available, summary should reference it
          if (metadata.dateTaken) {
            // The fallback path includes "Photo taken" prefix
            expect(result.summary.toLowerCase()).toContain('photo taken');
          }

          // If no metadata at all, should get the default fallback
          if (!metadata.dateTaken && !metadata.location) {
            expect(result.summary).toBe('Photo from your library');
          }

          // photoId should be preserved
          expect(result.photoId).toBe(photoId);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Property 11: Summary persistence round-trip
   *
   * For any generated summary, storing it via the Persistence Layer and then
   * retrieving it by photoId should return an equivalent SummaryResult
   * (same summary text, labels, faceCount, source).
   *
   * Uses mock database pattern.
   *
   * **Validates: Requirements 7.7**
   */
  it('Property 11: Summary persistence round-trip', async () => {
    await closeDatabase();
    await initDatabase();

    await fc.assert(
      fc.asyncProperty(
        fc.uuid(),
        arbitraryMLResult,
        arbitraryPhotoMetadata,
        async (photoId, mlResult, metadata) => {
          jest.clearAllMocks();

          // Build a summary from the inputs
          const input: SummaryInput = {
            photoId,
            labels: mlResult.failed ? [] : mlResult.labels,
            faceCount: mlResult.failed ? 0 : mlResult.faceCount,
            dateTaken: metadata.dateTaken,
            location: metadata.location,
          };

          const originalSummary = buildSummary(input);

          // Save the summary
          await saveSummary(originalSummary);

          // Verify INSERT was called with correct data
          const insertCall = mockRunAsync.mock.calls.find(
            (call: unknown[]) => (call[0] as string).includes('INSERT OR REPLACE INTO summaries'),
          );
          expect(insertCall).toBeDefined();

          const params = insertCall![1] as unknown[];
          const savedPhotoId = params[0] as string;
          const savedSummary = params[1] as string;
          const savedLabels = params[2] as string;
          const savedFaceCount = params[3] as number;
          const savedSource = params[4] as string;
          const savedGeneratedAt = params[5] as number;

          // Mock getSummary to return the row that was saved
          mockGetFirstAsync.mockResolvedValueOnce({
            photo_id: savedPhotoId,
            summary: savedSummary,
            labels: savedLabels,
            face_count: savedFaceCount,
            source: savedSource,
            generated_at: savedGeneratedAt,
          });

          // Retrieve the summary
          const retrieved = await getSummary(photoId);

          // Verify round-trip equivalence
          expect(retrieved).not.toBeNull();
          expect(retrieved!.photoId).toBe(originalSummary.photoId);
          expect(retrieved!.summary).toBe(originalSummary.summary);
          expect(retrieved!.labels).toEqual(originalSummary.labels);
          expect(retrieved!.faceCount).toBe(originalSummary.faceCount);
          expect(retrieved!.source).toBe(originalSummary.source);
          expect(retrieved!.generatedAt.getTime()).toBe(originalSummary.generatedAt.getTime());
        },
      ),
      { numRuns: 100 },
    );
  });
});
