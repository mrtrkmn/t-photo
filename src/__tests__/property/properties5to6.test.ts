/**
 * Property tests for Properties 5-6:
 *   5. Gallery loading batch size constraint
 *   6. Photo sort order
 *
 * Feature: photo-swipe-reviewer
 */
import * as fc from 'fast-check';
import * as MediaLibrary from 'expo-media-library';
import { arbitraryGalleryBatch } from './generators';
import type { PhotoItem, SortOrder } from '../../types';

// ── Mock expo-media-library ──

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
  return {
    MediaType,
    SortBy,
    getAssetsAsync: jest.fn(),
  };
});

import {
  loadBatch,
  resetSkippedCount,
  isValidAsset,
  assetToPhotoItem,
} from '../../services/GalleryLoader';

/**
 * Builds a mock MediaLibrary.Asset from a gallery batch entry.
 * Corrupted entries get zero dimensions to trigger isValidAsset rejection.
 */
function batchEntryToAsset(
  entry: { photo: PhotoItem; corrupted: boolean },
): MediaLibrary.Asset {
  return {
    id: entry.photo.id,
    filename: entry.corrupted ? 'corrupted.gif' : `photo_${entry.photo.id}.jpg`,
    uri: entry.corrupted ? '' : entry.photo.uri,
    mediaType: 'photo' as MediaLibrary.MediaTypeValue,
    width: entry.corrupted ? 0 : entry.photo.width,
    height: entry.corrupted ? 0 : entry.photo.height,
    creationTime: entry.photo.dateTaken ? entry.photo.dateTaken.getTime() : Date.now(),
    modificationTime: Date.now(),
    duration: 0,
  };
}

describe('Property Tests: Properties 5-6', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetSkippedCount();
  });

  /**
   * Property 5: Gallery loading batch size
   *
   * For any gallery of N photos, each batch returned by the Gallery Loader
   * should contain at most 50 items, and the total items across all batches
   * should equal the number of valid (non-corrupted, supported format) photos
   * in the gallery.
   *
   * **Validates: Requirements 2.1, 2.5**
   */
  it('Property 5: Gallery loading batch size', async () => {
    await fc.assert(
      fc.asyncProperty(
        arbitraryGalleryBatch,
        async (batch) => {
          jest.clearAllMocks();
          resetSkippedCount();

          const allAssets = batch.map(batchEntryToAsset);

          // Determine which assets are valid (non-corrupted, supported format)
          const validCount = allAssets.filter((a) => isValidAsset(a)).length;

          // Mock getAssetsAsync to serve assets in pages of up to 50
          // Each call returns a slice of allAssets based on pagination
          let callIndex = 0;
          (MediaLibrary.getAssetsAsync as jest.Mock).mockImplementation(
            async (opts: { first: number; after?: string }) => {
              const startIdx = opts.after ? parseInt(opts.after, 10) : 0;
              const pageSize = opts.first;
              const slice = allAssets.slice(startIdx, startIdx + pageSize);
              const endIdx = startIdx + slice.length;
              return {
                assets: slice,
                endCursor: String(endIdx),
                hasNextPage: endIdx < allAssets.length,
                totalCount: allAssets.length,
              };
            },
          );

          // Load all batches with limit=50 (the standard batch size)
          const BATCH_LIMIT = 50;
          let totalCollected = 0;
          let offset = 0;
          let batchResult: PhotoItem[];

          do {
            batchResult = await loadBatch(offset, BATCH_LIMIT, 'newest_first');

            // Each batch must contain at most 50 items
            expect(batchResult.length).toBeLessThanOrEqual(BATCH_LIMIT);

            totalCollected += batchResult.length;
            offset += batchResult.length;
          } while (batchResult.length === BATCH_LIMIT);

          // Total items across all batches should equal valid photo count
          expect(totalCollected).toBe(validCount);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Property 6: Photo sort order
   *
   * For any collection of photos with date-taken metadata, after sorting with
   * newest_first order, each photo's dateTaken should be >= the next photo's
   * dateTaken. For oldest_first, the inverse should hold.
   *
   * **Validates: Requirements 2.2**
   */
  it('Property 6: Photo sort order', async () => {
    // Generate photos that all have valid non-null dateTaken for meaningful sort testing.
    // Use integer timestamps to avoid NaN dates from fc.date().
    const arbitraryDatedPhotos = fc.array(
      fc.record({
        id: fc.uuid(),
        dateTaken: fc.integer({
          min: new Date('2000-01-01').getTime(),
          max: new Date('2030-12-31').getTime(),
        }).map((ts) => new Date(ts)),
      }),
      { minLength: 2, maxLength: 60 },
    );

    const arbitrarySortOrder: fc.Arbitrary<SortOrder> = fc.constantFrom(
      'newest_first' as const,
      'oldest_first' as const,
    );

    await fc.assert(
      fc.asyncProperty(
        arbitraryDatedPhotos,
        arbitrarySortOrder,
        async (photos, sortOrder) => {
          jest.clearAllMocks();
          resetSkippedCount();

          // Sort the photos as the GalleryLoader would (simulating the platform sort)
          const sorted = [...photos].sort((a, b) => {
            if (sortOrder === 'newest_first') {
              return b.dateTaken.getTime() - a.dateTaken.getTime();
            }
            return a.dateTaken.getTime() - b.dateTaken.getTime();
          });

          // Build mock assets in the pre-sorted order (as the platform would return them)
          const assets: MediaLibrary.Asset[] = sorted.map((p) => ({
            id: p.id,
            filename: `photo_${p.id}.jpg`,
            uri: `file:///photos/${p.id}.jpg`,
            mediaType: 'photo' as MediaLibrary.MediaTypeValue,
            width: 1920,
            height: 1080,
            creationTime: p.dateTaken.getTime(),
            modificationTime: Date.now(),
            duration: 0,
          }));

          // Mock getAssetsAsync to return assets in pages
          (MediaLibrary.getAssetsAsync as jest.Mock).mockImplementation(
            async (opts: { first: number; after?: string }) => {
              const startIdx = opts.after ? parseInt(opts.after, 10) : 0;
              const pageSize = opts.first;
              const slice = assets.slice(startIdx, startIdx + pageSize);
              const endIdx = startIdx + slice.length;
              return {
                assets: slice,
                endCursor: String(endIdx),
                hasNextPage: endIdx < assets.length,
                totalCount: assets.length,
              };
            },
          );

          // Load all photos through the GalleryLoader
          const BATCH_LIMIT = 50;
          const allPhotos: PhotoItem[] = [];
          let offset = 0;
          let batchResult: PhotoItem[];

          do {
            batchResult = await loadBatch(offset, BATCH_LIMIT, sortOrder);
            allPhotos.push(...batchResult);
            offset += batchResult.length;
          } while (batchResult.length === BATCH_LIMIT);

          // Verify sort order: each photo's dateTaken should respect the ordering
          for (let i = 0; i < allPhotos.length - 1; i++) {
            const current = allPhotos[i].dateTaken;
            const next = allPhotos[i + 1].dateTaken;

            // Both should be non-null since we generated photos with dates
            expect(current).not.toBeNull();
            expect(next).not.toBeNull();

            if (sortOrder === 'newest_first') {
              // Each photo's dateTaken >= next photo's dateTaken
              expect(current!.getTime()).toBeGreaterThanOrEqual(next!.getTime());
            } else {
              // oldest_first: each photo's dateTaken <= next photo's dateTaken
              expect(current!.getTime()).toBeLessThanOrEqual(next!.getTime());
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
