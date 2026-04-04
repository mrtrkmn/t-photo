// Photo Swipe Reviewer - Image Cache Service
// Manages preloading, caching, and memory-limited LRU eviction of photo images.
// Preloads next 3 thumbnails + next 1 full resolution ahead of current index.
// Evicts photos >5 positions behind current index.
// Enforces a 150 MB total memory cap with LRU eviction.

import { Image } from 'react-native';

/** Priority level for cached images */
export type CachePriority = 'thumbnail' | 'full';

/** A single entry in the image cache */
export interface CacheEntry {
  photoId: string;
  priority: CachePriority;
  /** Estimated size in bytes */
  sizeBytes: number;
  /** Timestamp of last access (for LRU) */
  lastAccessedAt: number;
  /** Index in the photo queue (if known) */
  queueIndex: number | null;
}

/** Default memory limit in megabytes */
export const DEFAULT_MEMORY_LIMIT_MB = 150;

/** Estimated thumbnail size: ~100 KB */
export const ESTIMATED_THUMBNAIL_SIZE_BYTES = 100 * 1024;

/** Estimated full resolution size: ~5 MB */
export const ESTIMATED_FULL_SIZE_BYTES = 5 * 1024 * 1024;

/** Number of thumbnails to preload ahead */
export const PRELOAD_THUMBNAIL_COUNT = 3;

/** Number of full-resolution images to preload ahead */
export const PRELOAD_FULL_COUNT = 1;

/** Eviction buffer: photos more than this many positions behind are evicted */
export const EVICTION_BUFFER = 5;

/**
 * Builds a composite cache key from photoId and priority.
 */
export function cacheKey(photoId: string, priority: CachePriority): string {
  return `${photoId}:${priority}`;
}

/**
 * ImageCacheService manages an in-memory LRU cache of photo images.
 *
 * It tracks entries by photoId + priority, estimates memory usage,
 * and evicts least-recently-used entries when the memory limit is reached.
 */
export class ImageCacheService {
  /** Map of cache key → CacheEntry */
  private cache: Map<string, CacheEntry> = new Map();

  /** Total memory limit in bytes */
  private memoryLimitBytes: number;

  /** Current total estimated memory usage in bytes */
  private currentMemoryBytes: number = 0;

  /** Mapping from photoId to its queue index (set via updatePhotoIndex) */
  private photoIndexMap: Map<string, number> = new Map();

  /** Whether the cache is operating in low-memory mode */
  private _lowMemoryMode: boolean = false;

  /** The photoId of the current photo (used to preserve it during aggressive eviction) */
  private _currentPhotoId: string | null = null;

  constructor(memoryLimitMB: number = DEFAULT_MEMORY_LIMIT_MB) {
    this.memoryLimitBytes = memoryLimitMB * 1024 * 1024;
  }

  /**
   * Returns the estimated size in bytes for a given priority level.
   */
  estimateSize(priority: CachePriority): number {
    return priority === 'thumbnail'
      ? ESTIMATED_THUMBNAIL_SIZE_BYTES
      : ESTIMATED_FULL_SIZE_BYTES;
  }

  /**
   * Registers the queue index for a photoId so eviction can use positional info.
   */
  updatePhotoIndex(photoId: string, index: number): void {
    this.photoIndexMap.set(photoId, index);
  }

  /**
   * Registers queue indices for a batch of photoIds starting at a given offset.
   */
  updatePhotoIndices(photoIds: string[], startIndex: number): void {
    photoIds.forEach((id, i) => {
      this.photoIndexMap.set(id, startIndex + i);
    });
  }

  /**
   * Returns whether a given photoId + priority is currently cached.
   */
  has(photoId: string, priority: CachePriority): boolean {
    return this.cache.has(cacheKey(photoId, priority));
  }

  /**
   * Touches a cache entry to update its last-accessed timestamp (for LRU).
   */
  touch(photoId: string, priority: CachePriority): void {
    const key = cacheKey(photoId, priority);
    const entry = this.cache.get(key);
    if (entry) {
      entry.lastAccessedAt = Date.now();
    }
  }

  /**
   * Preloads images for the given photoIds at the specified priority.
   *
   * For each photoId not already cached at that priority, an entry is added
   * to the cache and Image.prefetch is called. If adding the entry would
   * exceed the memory limit, LRU eviction runs first.
   *
   * Implements design interface: preload(photoIds, priority)
   */
  preload(photoIds: string[], priority: CachePriority): void {
    for (const photoId of photoIds) {
      const key = cacheKey(photoId, priority);

      // Already cached — just touch it
      if (this.cache.has(key)) {
        this.touch(photoId, priority);
        continue;
      }

      const sizeBytes = this.estimateSize(priority);

      // Evict LRU entries if adding this would exceed the limit
      this.ensureCapacity(sizeBytes);

      // If a single entry is larger than the entire limit, skip it
      if (sizeBytes > this.memoryLimitBytes) {
        continue;
      }

      const entry: CacheEntry = {
        photoId,
        priority,
        sizeBytes,
        lastAccessedAt: Date.now(),
        queueIndex: this.photoIndexMap.get(photoId) ?? null,
      };

      this.cache.set(key, entry);
      this.currentMemoryBytes += sizeBytes;

      // Trigger actual image prefetch (fire-and-forget)
      this.prefetchImage(photoId, priority);
    }
  }

  /**
   * Evicts all cached entries for photos more than `buffer` positions
   * behind the given currentIndex.
   *
   * Implements design interface: evictBefore(currentIndex, buffer)
   */
  evictBefore(currentIndex: number, buffer: number): void {
    const threshold = currentIndex - buffer;
    const keysToEvict: string[] = [];

    for (const [key, entry] of this.cache) {
      if (entry.queueIndex !== null && entry.queueIndex < threshold) {
        keysToEvict.push(key);
      }
    }

    for (const key of keysToEvict) {
      this.evictByKey(key);
    }
  }

  /**
   * Returns the current estimated memory usage in megabytes.
   *
   * Implements design interface: getMemoryUsageMB()
   */
  getMemoryUsageMB(): number {
    return this.currentMemoryBytes / (1024 * 1024);
  }

  /**
   * Clears all entries from the cache.
   *
   * Implements design interface: clearAll()
   */
  clearAll(): void {
    this.cache.clear();
    this.currentMemoryBytes = 0;
  }

  /**
   * Returns the number of entries currently in the cache.
   */
  getEntryCount(): number {
    return this.cache.size;
  }

  /**
   * Returns all current cache entries (for testing/debugging).
   */
  getEntries(): CacheEntry[] {
    return Array.from(this.cache.values());
  }

  /**
   * Returns whether the cache is currently in low-memory mode.
   */
  get isLowMemoryMode(): boolean {
    return this._lowMemoryMode;
  }

  /**
   * Handles a low-memory warning by aggressively evicting the cache
   * (keeping only the current photo) and reducing preload count to 1.
   *
   * @param currentPhotoId - The photoId of the currently displayed photo to preserve.
   */
  handleLowMemoryWarning(currentPhotoId?: string): void {
    this._lowMemoryMode = true;

    if (currentPhotoId) {
      this._currentPhotoId = currentPhotoId;
    }

    // Aggressively evict everything except the current photo
    const keysToEvict: string[] = [];
    for (const [key, entry] of this.cache) {
      if (this._currentPhotoId && entry.photoId === this._currentPhotoId) {
        continue; // Keep the current photo
      }
      keysToEvict.push(key);
    }

    for (const key of keysToEvict) {
      this.evictByKey(key);
    }
  }

  /**
   * Exits low-memory mode, restoring normal preload behavior.
   */
  resetLowMemoryMode(): void {
    this._lowMemoryMode = false;
  }

  /**
   * Convenience method: preloads around the current index per the spec.
   * - Next 3 photos as thumbnails
   * - Next 1 photo at full resolution
   * - Evicts photos >5 positions behind
   *
   * @param currentIndex - The current photo index in the queue
   * @param photoQueue - The full ordered list of photo IDs
   */
  preloadAroundIndex(currentIndex: number, photoQueue: string[]): void {
    // Track the current photo for low-memory eviction
    if (currentIndex >= 0 && currentIndex < photoQueue.length) {
      this._currentPhotoId = photoQueue[currentIndex];
    }

    // In low-memory mode, only preload 1 ahead instead of 3 thumbnails + 1 full
    const thumbnailCount = this._lowMemoryMode ? 1 : PRELOAD_THUMBNAIL_COUNT;

    // Register indices for the relevant range
    const startPreload = currentIndex + 1;
    const endPreload = Math.min(
      currentIndex + 1 + thumbnailCount,
      photoQueue.length,
    );

    // Update index mapping for photos in the preload window
    for (let i = Math.max(0, currentIndex - EVICTION_BUFFER - 1); i < Math.min(photoQueue.length, endPreload); i++) {
      this.updatePhotoIndex(photoQueue[i], i);
    }

    // Also register the current photo's index
    if (currentIndex >= 0 && currentIndex < photoQueue.length) {
      this.updatePhotoIndex(photoQueue[currentIndex], currentIndex);
    }

    // Preload thumbnails (1 in low-memory mode, 3 normally)
    const thumbnailIds = photoQueue.slice(startPreload, endPreload);
    if (thumbnailIds.length > 0) {
      this.preload(thumbnailIds, 'thumbnail');
    }

    // Preload next 1 at full resolution
    if (startPreload < photoQueue.length) {
      this.preload([photoQueue[startPreload]], 'full');
    }

    // Evict photos more than 5 positions behind
    this.evictBefore(currentIndex, EVICTION_BUFFER);
  }

  /**
   * Ensures there is enough capacity for `requiredBytes` by evicting
   * least-recently-used entries until the limit is satisfied.
   */
  private ensureCapacity(requiredBytes: number): void {
    while (
      this.currentMemoryBytes + requiredBytes > this.memoryLimitBytes &&
      this.cache.size > 0
    ) {
      this.evictLRU();
    }
  }

  /**
   * Evicts the least-recently-used cache entry.
   */
  private evictLRU(): void {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;

    for (const [key, entry] of this.cache) {
      if (entry.lastAccessedAt < oldestTime) {
        oldestTime = entry.lastAccessedAt;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.evictByKey(oldestKey);
    }
  }

  /**
   * Removes a single entry from the cache by its key.
   */
  private evictByKey(key: string): void {
    const entry = this.cache.get(key);
    if (entry) {
      this.currentMemoryBytes -= entry.sizeBytes;
      this.cache.delete(key);
    }
  }

  /**
   * Triggers the actual image prefetch via React Native's Image.prefetch.
   * This is fire-and-forget; failures are silently ignored.
   */
  private prefetchImage(photoId: string, priority: CachePriority): void {
    try {
      // In a real app, we'd resolve the URI from the photoId.
      // For now, we use the photoId as the URI (it's typically a content:// or ph:// URI).
      // Thumbnail vs full resolution would use different URI parameters or sizes.
      Image.prefetch(photoId).catch(() => {
        // Silently ignore prefetch failures — the image will load on demand
      });
    } catch {
      // Silently ignore synchronous errors
    }
  }
}

/**
 * Singleton instance of the ImageCacheService.
 */
const imageCache = new ImageCacheService();

export default imageCache;
