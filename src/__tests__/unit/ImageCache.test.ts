import {
  ImageCacheService,
  cacheKey,
  ESTIMATED_THUMBNAIL_SIZE_BYTES,
  ESTIMATED_FULL_SIZE_BYTES,
  PRELOAD_THUMBNAIL_COUNT,
  PRELOAD_FULL_COUNT,
  EVICTION_BUFFER,
  DEFAULT_MEMORY_LIMIT_MB,
} from '../../services/ImageCache';

// Mock React Native's Image.prefetch
jest.mock('react-native', () => ({
  Image: {
    prefetch: jest.fn().mockResolvedValue(undefined),
  },
}));

describe('ImageCacheService', () => {
  let cache: ImageCacheService;

  beforeEach(() => {
    cache = new ImageCacheService();
  });

  describe('cacheKey', () => {
    it('creates composite key from photoId and priority', () => {
      expect(cacheKey('photo-1', 'thumbnail')).toBe('photo-1:thumbnail');
      expect(cacheKey('photo-1', 'full')).toBe('photo-1:full');
    });
  });

  describe('preload', () => {
    it('adds entries to the cache', () => {
      cache.preload(['photo-1', 'photo-2'], 'thumbnail');
      expect(cache.has('photo-1', 'thumbnail')).toBe(true);
      expect(cache.has('photo-2', 'thumbnail')).toBe(true);
      expect(cache.getEntryCount()).toBe(2);
    });

    it('does not duplicate already-cached entries', () => {
      cache.preload(['photo-1'], 'thumbnail');
      cache.preload(['photo-1'], 'thumbnail');
      expect(cache.getEntryCount()).toBe(1);
    });

    it('allows same photoId at different priorities', () => {
      cache.preload(['photo-1'], 'thumbnail');
      cache.preload(['photo-1'], 'full');
      expect(cache.has('photo-1', 'thumbnail')).toBe(true);
      expect(cache.has('photo-1', 'full')).toBe(true);
      expect(cache.getEntryCount()).toBe(2);
    });

    it('tracks memory usage for thumbnails', () => {
      cache.preload(['photo-1'], 'thumbnail');
      const expectedMB = ESTIMATED_THUMBNAIL_SIZE_BYTES / (1024 * 1024);
      expect(cache.getMemoryUsageMB()).toBeCloseTo(expectedMB, 4);
    });

    it('tracks memory usage for full resolution', () => {
      cache.preload(['photo-1'], 'full');
      const expectedMB = ESTIMATED_FULL_SIZE_BYTES / (1024 * 1024);
      expect(cache.getMemoryUsageMB()).toBeCloseTo(expectedMB, 4);
    });
  });

  describe('evictBefore', () => {
    it('evicts entries with queue index below threshold', () => {
      cache.updatePhotoIndex('photo-0', 0);
      cache.updatePhotoIndex('photo-1', 1);
      cache.updatePhotoIndex('photo-5', 5);
      cache.updatePhotoIndex('photo-10', 10);

      cache.preload(['photo-0', 'photo-1', 'photo-5', 'photo-10'], 'thumbnail');
      expect(cache.getEntryCount()).toBe(4);

      // Current index 10, buffer 5 → threshold = 5, evict index < 5
      cache.evictBefore(10, 5);

      expect(cache.has('photo-0', 'thumbnail')).toBe(false);
      expect(cache.has('photo-1', 'thumbnail')).toBe(false);
      expect(cache.has('photo-5', 'thumbnail')).toBe(true);
      expect(cache.has('photo-10', 'thumbnail')).toBe(true);
      expect(cache.getEntryCount()).toBe(2);
    });

    it('does not evict entries without a queue index', () => {
      // No index registered for photo-x
      cache.preload(['photo-x'], 'thumbnail');
      cache.evictBefore(100, 5);
      expect(cache.has('photo-x', 'thumbnail')).toBe(true);
    });

    it('reduces memory usage when evicting', () => {
      cache.updatePhotoIndex('photo-0', 0);
      cache.preload(['photo-0'], 'full');
      const before = cache.getMemoryUsageMB();
      expect(before).toBeGreaterThan(0);

      cache.evictBefore(10, 5);
      expect(cache.getMemoryUsageMB()).toBe(0);
    });
  });

  describe('LRU eviction under memory limit', () => {
    it('evicts LRU entries when memory limit is reached', () => {
      // Use a tiny limit: 1 MB
      const tinyCache = new ImageCacheService(1);

      // Full resolution is ~5 MB, so it won't fit after the first one
      // But thumbnails are ~100 KB, so we can fit ~10 of them
      const ids = Array.from({ length: 15 }, (_, i) => `photo-${i}`);
      tinyCache.preload(ids, 'thumbnail');

      // Memory should not exceed 1 MB
      expect(tinyCache.getMemoryUsageMB()).toBeLessThanOrEqual(1);
    });

    it('never exceeds the configured memory limit', () => {
      const smallCache = new ImageCacheService(10); // 10 MB limit

      // Load 5 full-res images (5 MB each = 25 MB total, exceeds 10 MB)
      const ids = Array.from({ length: 5 }, (_, i) => `photo-${i}`);
      smallCache.preload(ids, 'full');

      expect(smallCache.getMemoryUsageMB()).toBeLessThanOrEqual(10);
    });

    it('evicts oldest-accessed entries first', () => {
      // 10 MB limit, full images are 5 MB each → max 2 at a time
      const smallCache = new ImageCacheService(10);

      smallCache.preload(['photo-a'], 'full');
      // Advance time slightly
      smallCache.preload(['photo-b'], 'full');

      // Both should fit (5 + 5 = 10)
      expect(smallCache.has('photo-a', 'full')).toBe(true);
      expect(smallCache.has('photo-b', 'full')).toBe(true);

      // Adding a third should evict the oldest (photo-a)
      smallCache.preload(['photo-c'], 'full');
      expect(smallCache.has('photo-a', 'full')).toBe(false);
      expect(smallCache.has('photo-c', 'full')).toBe(true);
    });
  });

  describe('clearAll', () => {
    it('removes all entries and resets memory', () => {
      cache.preload(['photo-1', 'photo-2', 'photo-3'], 'thumbnail');
      cache.preload(['photo-1'], 'full');
      expect(cache.getEntryCount()).toBeGreaterThan(0);
      expect(cache.getMemoryUsageMB()).toBeGreaterThan(0);

      cache.clearAll();
      expect(cache.getEntryCount()).toBe(0);
      expect(cache.getMemoryUsageMB()).toBe(0);
    });
  });

  describe('preloadAroundIndex', () => {
    const queue = Array.from({ length: 20 }, (_, i) => `photo-${i}`);

    it('preloads next 3 thumbnails and next 1 full resolution', () => {
      cache.preloadAroundIndex(5, queue);

      // Next 3 thumbnails: indices 6, 7, 8
      expect(cache.has('photo-6', 'thumbnail')).toBe(true);
      expect(cache.has('photo-7', 'thumbnail')).toBe(true);
      expect(cache.has('photo-8', 'thumbnail')).toBe(true);

      // Next 1 full resolution: index 6
      expect(cache.has('photo-6', 'full')).toBe(true);

      // Should NOT have preloaded index 9 as thumbnail
      expect(cache.has('photo-9', 'thumbnail')).toBe(false);
    });

    it('evicts photos more than 5 positions behind', () => {
      // First, preload around index 0 to cache early photos
      cache.preloadAroundIndex(0, queue);
      expect(cache.has('photo-1', 'thumbnail')).toBe(true);

      // Register indices for photos that will be behind
      for (let i = 0; i < queue.length; i++) {
        cache.updatePhotoIndex(queue[i], i);
      }

      // Preload some early photos manually
      cache.preload(['photo-0', 'photo-1', 'photo-2'], 'thumbnail');

      // Now move to index 10 — photos at index < 5 should be evicted
      cache.preloadAroundIndex(10, queue);

      expect(cache.has('photo-0', 'thumbnail')).toBe(false);
      expect(cache.has('photo-1', 'thumbnail')).toBe(false);
      expect(cache.has('photo-2', 'thumbnail')).toBe(false);
    });

    it('handles end of queue gracefully', () => {
      cache.preloadAroundIndex(18, queue);

      // Only photo-19 is available for preload
      expect(cache.has('photo-19', 'thumbnail')).toBe(true);
      expect(cache.has('photo-19', 'full')).toBe(true);
      // No crash, no out-of-bounds
      expect(cache.getEntryCount()).toBe(2);
    });

    it('handles empty queue', () => {
      cache.preloadAroundIndex(0, []);
      expect(cache.getEntryCount()).toBe(0);
    });
  });

  describe('150 MB memory cap enforcement', () => {
    it('default cache uses 150 MB limit', () => {
      const defaultCache = new ImageCacheService();
      // Load enough full-res images to exceed 150 MB (each ~5 MB, so 31 would be 155 MB)
      const ids = Array.from({ length: 35 }, (_, i) => `photo-${i}`);
      defaultCache.preload(ids, 'full');

      expect(defaultCache.getMemoryUsageMB()).toBeLessThanOrEqual(DEFAULT_MEMORY_LIMIT_MB);
    });

    it('stays within 150 MB when mixing thumbnails and full-res images', () => {
      const defaultCache = new ImageCacheService();
      // Load 25 full-res (125 MB) + many thumbnails
      const fullIds = Array.from({ length: 25 }, (_, i) => `full-${i}`);
      const thumbIds = Array.from({ length: 500 }, (_, i) => `thumb-${i}`);

      defaultCache.preload(fullIds, 'full');
      defaultCache.preload(thumbIds, 'thumbnail');

      expect(defaultCache.getMemoryUsageMB()).toBeLessThanOrEqual(DEFAULT_MEMORY_LIMIT_MB);
    });
  });

  describe('large gallery simulation (10k+ photos)', () => {
    it('handles sequential preloadAroundIndex across 10k photos without exceeding 150 MB', () => {
      const largeCache = new ImageCacheService();
      const gallerySize = 10000;
      const queue = Array.from({ length: gallerySize }, (_, i) => `photo-${i}`);

      // Simulate swiping through every 100th photo to cover the gallery
      for (let i = 0; i < gallerySize; i += 100) {
        largeCache.preloadAroundIndex(i, queue);
        expect(largeCache.getMemoryUsageMB()).toBeLessThanOrEqual(DEFAULT_MEMORY_LIMIT_MB);
      }
    });

    it('memory stays bounded when loading many full-res images sequentially', () => {
      const largeCache = new ImageCacheService();
      // Simulate loading 200 full-res images one batch at a time
      for (let batch = 0; batch < 20; batch++) {
        const ids = Array.from({ length: 10 }, (_, i) => `photo-${batch * 10 + i}`);
        largeCache.preload(ids, 'full');
        expect(largeCache.getMemoryUsageMB()).toBeLessThanOrEqual(DEFAULT_MEMORY_LIMIT_MB);
      }
    });

    it('LRU eviction preserves most recently accessed entries under load', () => {
      const largeCache = new ImageCacheService();
      // Load 30 full-res images (150 MB exactly fills the cache)
      const ids = Array.from({ length: 30 }, (_, i) => `photo-${i}`);
      largeCache.preload(ids, 'full');

      // Touch photo-29 (most recent) to ensure it's kept
      largeCache.touch('photo-29', 'full');

      // Load one more to trigger eviction
      largeCache.preload(['photo-30'], 'full');

      // Most recently touched should survive
      expect(largeCache.has('photo-29', 'full')).toBe(true);
      expect(largeCache.has('photo-30', 'full')).toBe(true);
      // Oldest untouched should be evicted
      expect(largeCache.has('photo-0', 'full')).toBe(false);
      expect(largeCache.getMemoryUsageMB()).toBeLessThanOrEqual(DEFAULT_MEMORY_LIMIT_MB);
    });

    it('getMemoryUsageMB never exceeds 150 MB after mixed operations', () => {
      const largeCache = new ImageCacheService();
      const queue = Array.from({ length: 10000 }, (_, i) => `photo-${i}`);

      // Register all indices
      largeCache.updatePhotoIndices(queue, 0);

      // Simulate a realistic review session: preload, touch, evict
      for (let i = 0; i < 500; i += 5) {
        largeCache.preloadAroundIndex(i, queue);
        // Touch current photo
        if (i > 0) {
          largeCache.touch(queue[i], 'thumbnail');
        }
        expect(largeCache.getMemoryUsageMB()).toBeLessThanOrEqual(DEFAULT_MEMORY_LIMIT_MB);
      }
    });
  });

  describe('low-memory mode', () => {
    const queue = Array.from({ length: 20 }, (_, i) => `photo-${i}`);

    it('isLowMemoryMode is false by default', () => {
      expect(cache.isLowMemoryMode).toBe(false);
    });

    it('handleLowMemoryWarning sets low-memory mode', () => {
      cache.handleLowMemoryWarning('photo-5');
      expect(cache.isLowMemoryMode).toBe(true);
    });

    it('handleLowMemoryWarning aggressively evicts cache keeping only current photo', () => {
      cache.preload(['photo-3', 'photo-4', 'photo-5', 'photo-6', 'photo-7'], 'thumbnail');
      cache.preload(['photo-5'], 'full');
      expect(cache.getEntryCount()).toBe(6);

      cache.handleLowMemoryWarning('photo-5');

      // Only photo-5 entries should remain
      expect(cache.has('photo-5', 'thumbnail')).toBe(true);
      expect(cache.has('photo-5', 'full')).toBe(true);
      expect(cache.has('photo-3', 'thumbnail')).toBe(false);
      expect(cache.has('photo-4', 'thumbnail')).toBe(false);
      expect(cache.has('photo-6', 'thumbnail')).toBe(false);
      expect(cache.has('photo-7', 'thumbnail')).toBe(false);
      expect(cache.getEntryCount()).toBe(2);
    });

    it('handleLowMemoryWarning without currentPhotoId clears entire cache', () => {
      cache.preload(['photo-1', 'photo-2', 'photo-3'], 'thumbnail');
      expect(cache.getEntryCount()).toBe(3);

      cache.handleLowMemoryWarning();

      expect(cache.getEntryCount()).toBe(0);
      expect(cache.getMemoryUsageMB()).toBe(0);
    });

    it('preloadAroundIndex preloads only 1 thumbnail ahead in low-memory mode', () => {
      cache.handleLowMemoryWarning('photo-5');
      cache.preloadAroundIndex(5, queue);

      // Should only preload 1 thumbnail ahead (index 6)
      expect(cache.has('photo-6', 'thumbnail')).toBe(true);
      // Should NOT preload indices 7 and 8
      expect(cache.has('photo-7', 'thumbnail')).toBe(false);
      expect(cache.has('photo-8', 'thumbnail')).toBe(false);

      // Should still preload 1 full resolution
      expect(cache.has('photo-6', 'full')).toBe(true);
    });

    it('resetLowMemoryMode restores normal preload behavior', () => {
      cache.handleLowMemoryWarning('photo-5');
      expect(cache.isLowMemoryMode).toBe(true);

      cache.resetLowMemoryMode();
      expect(cache.isLowMemoryMode).toBe(false);

      // After reset, preloadAroundIndex should preload 3 thumbnails again
      cache.preloadAroundIndex(5, queue);
      expect(cache.has('photo-6', 'thumbnail')).toBe(true);
      expect(cache.has('photo-7', 'thumbnail')).toBe(true);
      expect(cache.has('photo-8', 'thumbnail')).toBe(true);
    });

    it('low-memory mode reduces memory usage significantly', () => {
      // Fill cache with many entries
      cache.preload(queue, 'thumbnail');
      cache.preload(queue.slice(0, 5), 'full');
      const memBefore = cache.getMemoryUsageMB();

      cache.handleLowMemoryWarning('photo-0');
      const memAfter = cache.getMemoryUsageMB();

      expect(memAfter).toBeLessThan(memBefore);
    });
  });

  describe('constants', () => {
    it('has correct default values per spec', () => {
      expect(DEFAULT_MEMORY_LIMIT_MB).toBe(150);
      expect(PRELOAD_THUMBNAIL_COUNT).toBe(3);
      expect(PRELOAD_FULL_COUNT).toBe(1);
      expect(EVICTION_BUFFER).toBe(5);
    });
  });
});
