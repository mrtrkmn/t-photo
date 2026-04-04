// Photo Swipe Reviewer - Prefetch Service
// Monitors the Photo_Queue and triggers GalleryLoader.loadBatch
// when fewer than 10 unloaded photos remain.
// Validates: Requirement 13.4

import GalleryLoader from './GalleryLoader';
import { PhotoItem, SortOrder } from '../types';

/** Threshold: prefetch when fewer than this many unloaded photos remain */
export const PREFETCH_THRESHOLD = 10;

/** Number of items to fetch per prefetch batch */
export const PREFETCH_BATCH_SIZE = 50;

export interface PrefetchResult {
  /** Whether a prefetch was triggered */
  triggered: boolean;
  /** New items fetched (empty if not triggered) */
  newItems: PhotoItem[];
}

/**
 * Checks whether the photo queue needs prefetching and fetches the next batch if so.
 *
 * The number of "remaining unloaded" photos is calculated as:
 *   totalPhotosInQueue - (currentIndex + 1)
 *
 * If that count is below PREFETCH_THRESHOLD (10), a new batch of
 * PREFETCH_BATCH_SIZE (50) items is loaded starting from the current queue length.
 *
 * @param currentIndex - The index of the photo currently being reviewed
 * @param photoQueue - The current ordered list of loaded PhotoItems
 * @param sortOrder - The sort order to use when loading
 * @param loader - Optional GalleryLoader override (for testing)
 * @returns PrefetchResult indicating whether prefetch occurred and any new items
 */
export async function checkAndPrefetch(
  currentIndex: number,
  photoQueue: PhotoItem[],
  sortOrder: SortOrder,
  loader: { loadBatch: typeof GalleryLoader.loadBatch } = GalleryLoader,
): Promise<PrefetchResult> {
  const remaining = photoQueue.length - (currentIndex + 1);

  if (remaining >= PREFETCH_THRESHOLD) {
    return { triggered: false, newItems: [] };
  }

  const newItems = await loader.loadBatch(
    photoQueue.length,
    PREFETCH_BATCH_SIZE,
    sortOrder,
  );

  return { triggered: true, newItems };
}
