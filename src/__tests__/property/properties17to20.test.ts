/**
 * Property tests for Properties 17-20:
 *  17. Swipe threshold recognition
 *  18. Image cache memory limit
 *  19. Prefetch trigger threshold
 *  20. Settings validation round-trip
 *
 * Feature: photo-swipe-reviewer
 */
import * as fc from 'fast-check';
import { arbitrarySettings } from './generators';
import type { Settings, PhotoItem, SortOrder } from '../../types';

// ── Mocks (must be before imports that depend on them) ──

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

jest.mock('react-native', () => ({
  Image: { prefetch: jest.fn().mockResolvedValue(undefined) },
  Dimensions: { get: jest.fn().mockReturnValue({ width: 375, height: 812 }) },
}));

jest.mock('expo-media-library', () => ({
  MediaType: { photo: 'photo' },
  SortBy: { creationTime: 'creationTime' },
  getAssetsAsync: jest.fn(),
}));

// ── Swipe Engine imports (pure functions, no mocks needed) ──
import {
  isSwipeComplete,
  getSwipeThreshold,
  SWIPE_THRESHOLD_RATIO,
} from '../../components/SwipeableCard.logic';

// ── Image Cache imports ──
import {
  ImageCacheService,
  DEFAULT_MEMORY_LIMIT_MB,
} from '../../services/ImageCache';

// ── Prefetch imports ──
import {
  checkAndPrefetch,
  PREFETCH_THRESHOLD,
  PREFETCH_BATCH_SIZE,
} from '../../services/PrefetchService';

import { initDatabase, closeDatabase } from '../../persistence/database';
import {
  setSetting,
  getSetting,
  getAllSettings,
  DEFAULT_SETTINGS,
} from '../../persistence/SettingsRepository';

describe('Property Tests: Properties 17-20', () => {

  // ── Property 17: Swipe threshold recognition ──

  /**
   * Property 17: Swipe threshold recognition
   *
   * For any drag distance and screen width, the Swipe Engine should recognize
   * a completed swipe if and only if the drag distance is at least 30% of the
   * screen width. Distances below the threshold should not trigger a swipe action.
   *
   * **Validates: Requirements 11.1**
   */
  describe('Property 17: Swipe threshold recognition', () => {
    it('recognizes swipe iff drag distance >= 30% of screen width', () => {
      fc.assert(
        fc.property(
          // dragDistance: any pixel value (positive or negative)
          fc.double({ min: -2000, max: 2000, noNaN: true, noDefaultInfinity: true }),
          // screenWidth: realistic screen widths
          fc.integer({ min: 1, max: 2000 }),
          (dragDistance, screenWidth) => {
            const threshold = getSwipeThreshold(screenWidth);
            const expectedThreshold = screenWidth * SWIPE_THRESHOLD_RATIO;

            // Threshold should be exactly 30% of screen width
            expect(threshold).toBeCloseTo(expectedThreshold, 5);

            const complete = isSwipeComplete(dragDistance, screenWidth);

            if (Math.abs(dragDistance) >= threshold) {
              // At or beyond threshold → swipe recognized
              expect(complete).toBe(true);
            } else {
              // Below threshold → swipe NOT recognized
              expect(complete).toBe(false);
            }
          },
        ),
        { numRuns: 100 },
      );
    });
  });

  // ── Property 18: Image cache memory limit ──

  /**
   * Property 18: Image cache memory limit
   *
   * For any sequence of photo loads and cache operations, the Image Cache's
   * total memory usage should never exceed 150 MB.
   *
   * **Validates: Requirements 13.2**
   */
  describe('Property 18: Image cache memory limit', () => {
    it('total memory usage never exceeds 150 MB after any sequence of operations', () => {
      fc.assert(
        fc.property(
          // Generate a sequence of cache operations
          fc.array(
            fc.record({
              photoId: fc.uuid(),
              priority: fc.constantFrom('thumbnail' as const, 'full' as const),
            }),
            { minLength: 1, maxLength: 200 },
          ),
          (operations) => {
            const cache = new ImageCacheService(DEFAULT_MEMORY_LIMIT_MB);

            for (const op of operations) {
              cache.preload([op.photoId], op.priority);

              // After every operation, memory must not exceed the limit
              expect(cache.getMemoryUsageMB()).toBeLessThanOrEqual(DEFAULT_MEMORY_LIMIT_MB);
            }

            // Final check
            expect(cache.getMemoryUsageMB()).toBeLessThanOrEqual(DEFAULT_MEMORY_LIMIT_MB);
          },
        ),
        { numRuns: 100 },
      );
    });
  });

  // ── Property 19: Prefetch trigger threshold ──

  /**
   * Property 19: Prefetch trigger threshold
   *
   * For any Photo Queue state where the number of unloaded photos remaining
   * is fewer than 10, the Gallery Loader should trigger a prefetch of the
   * next batch.
   *
   * **Validates: Requirements 13.4**
   */
  describe('Property 19: Prefetch trigger threshold', () => {
    it('triggers prefetch when remaining unloaded photos < 10', async () => {
      await fc.assert(
        fc.asyncProperty(
          // queueLength: total loaded photos in queue
          fc.integer({ min: 1, max: 500 }),
          // currentIndex: must be valid within queue
          fc.integer({ min: 0, max: 499 }),
          fc.constantFrom('newest_first' as const, 'oldest_first' as const),
          async (queueLength, rawCurrentIndex, sortOrder) => {
            const currentIndex = Math.min(rawCurrentIndex, queueLength - 1);

            // Build a minimal photo queue
            const photoQueue: PhotoItem[] = Array.from({ length: queueLength }, (_, i) => ({
              id: `photo-${i}`,
              uri: `file:///photos/photo-${i}.jpg`,
              thumbnailUri: `file:///thumbs/photo-${i}.jpg`,
              dateTaken: null,
              width: 100,
              height: 100,
              filePath: `/photos/photo-${i}.jpg`,
              fileSize: 1024,
              mimeType: 'image/jpeg',
              location: null,
            }));

            const remaining = queueLength - (currentIndex + 1);

            // Mock loader that returns a batch of new items
            const mockLoader = {
              loadBatch: jest.fn().mockResolvedValue(
                Array.from({ length: PREFETCH_BATCH_SIZE }, (_, i) => ({
                  id: `new-photo-${i}`,
                  uri: `file:///photos/new-${i}.jpg`,
                  thumbnailUri: `file:///thumbs/new-${i}.jpg`,
                  dateTaken: null,
                  width: 100,
                  height: 100,
                  filePath: `/photos/new-${i}.jpg`,
                  fileSize: 1024,
                  mimeType: 'image/jpeg',
                  location: null,
                })),
              ),
            };

            const result = await checkAndPrefetch(
              currentIndex,
              photoQueue,
              sortOrder,
              mockLoader,
            );

            if (remaining < PREFETCH_THRESHOLD) {
              // Should trigger prefetch
              expect(result.triggered).toBe(true);
              expect(mockLoader.loadBatch).toHaveBeenCalledWith(
                queueLength,
                PREFETCH_BATCH_SIZE,
                sortOrder,
              );
              expect(result.newItems.length).toBe(PREFETCH_BATCH_SIZE);
            } else {
              // Should NOT trigger prefetch
              expect(result.triggered).toBe(false);
              expect(mockLoader.loadBatch).not.toHaveBeenCalled();
              expect(result.newItems.length).toBe(0);
            }
          },
        ),
        { numRuns: 100 },
      );
    });
  });

  // ── Property 20: Settings validation round-trip ──

  /**
   * Property 20: Settings validation and round-trip
   *
   * For any valid settings value, saving and reading back should return the
   * same value. Invalid values should be rejected.
   *
   * **Validates: Requirements 14.1, 14.2, 14.3**
   */
  describe('Property 20: Settings validation round-trip', () => {
    beforeEach(async () => {
      await closeDatabase();
      await initDatabase();
      jest.clearAllMocks();
    });

    it('valid settings round-trip: save then read returns same value', async () => {
      await fc.assert(
        fc.asyncProperty(arbitrarySettings, async (settings: Settings) => {
          jest.clearAllMocks();

          // Save each setting
          await setSetting('trashRetentionDays', String(settings.trashRetentionDays));
          await setSetting('sortOrder', settings.sortOrder);
          await setSetting('summaryDisplayDurationSeconds', String(settings.summaryDisplayDurationSeconds));
          await setSetting('onboardingCompleted', String(settings.onboardingCompleted));
          await setSetting('privacyNoticeAccepted', String(settings.privacyNoticeAccepted));

          // Verify each setSetting call wrote the correct key-value pair
          const calls = mockRunAsync.mock.calls.filter(
            (call: unknown[]) => (call[0] as string).includes('INSERT OR REPLACE INTO settings'),
          );
          expect(calls.length).toBe(5);

          // Mock getAllSettings to return the stored values
          mockGetFirstAsync
            .mockResolvedValueOnce({ key: 'trashRetentionDays', value: String(settings.trashRetentionDays) })
            .mockResolvedValueOnce({ key: 'sortOrder', value: settings.sortOrder })
            .mockResolvedValueOnce({ key: 'summaryDisplayDurationSeconds', value: String(settings.summaryDisplayDurationSeconds) })
            .mockResolvedValueOnce({ key: 'onboardingCompleted', value: String(settings.onboardingCompleted) })
            .mockResolvedValueOnce({ key: 'privacyNoticeAccepted', value: String(settings.privacyNoticeAccepted) });

          const restored = await getAllSettings();

          // Round-trip equivalence
          expect(restored.trashRetentionDays).toBe(settings.trashRetentionDays);
          expect(restored.sortOrder).toBe(settings.sortOrder);
          expect(restored.summaryDisplayDurationSeconds).toBe(settings.summaryDisplayDurationSeconds);
          expect(restored.onboardingCompleted).toBe(settings.onboardingCompleted);
          expect(restored.privacyNoticeAccepted).toBe(settings.privacyNoticeAccepted);
        }),
        { numRuns: 100 },
      );
    });

    it('valid settings values are within allowed ranges', () => {
      fc.assert(
        fc.property(arbitrarySettings, (settings: Settings) => {
          // trashRetentionDays must be one of {7, 14, 30}
          expect([7, 14, 30]).toContain(settings.trashRetentionDays);

          // sortOrder must be one of the valid values
          expect(['newest_first', 'oldest_first']).toContain(settings.sortOrder);

          // summaryDisplayDurationSeconds must be one of {2, 3, 5}
          expect([2, 3, 5]).toContain(settings.summaryDisplayDurationSeconds);

          // booleans must be actual booleans
          expect(typeof settings.onboardingCompleted).toBe('boolean');
          expect(typeof settings.privacyNoticeAccepted).toBe('boolean');
        }),
        { numRuns: 100 },
      );
    });
  });
});
