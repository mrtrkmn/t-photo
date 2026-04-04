// Mock expo-media-library to prevent import errors from GalleryLoader
jest.mock('expo-media-library', () => ({
  MediaType: { photo: 'photo' },
  SortBy: { creationTime: 'creationTime' },
  getAssetsAsync: jest.fn(),
}));

import {
  checkAndPrefetch,
  PREFETCH_THRESHOLD,
  PREFETCH_BATCH_SIZE,
  PrefetchResult,
} from '../../services/PrefetchService';
import { PhotoItem, SortOrder } from '../../types';

function makePhoto(id: string): PhotoItem {
  return {
    id,
    uri: `file:///photos/${id}.jpg`,
    thumbnailUri: `file:///photos/${id}_thumb.jpg`,
    dateTaken: new Date(),
    width: 1920,
    height: 1080,
    filePath: `file:///photos/${id}.jpg`,
    fileSize: 1024,
    mimeType: 'image/jpeg',
    location: null,
  };
}

function makeQueue(count: number): PhotoItem[] {
  return Array.from({ length: count }, (_, i) => makePhoto(`photo-${i}`));
}

function makeMockLoader(returnItems: PhotoItem[] = []) {
  return {
    loadBatch: jest.fn().mockResolvedValue(returnItems),
  };
}

describe('PrefetchService', () => {
  describe('checkAndPrefetch', () => {
    it('does not trigger when remaining photos >= threshold', async () => {
      const queue = makeQueue(20);
      const loader = makeMockLoader();

      const result = await checkAndPrefetch(0, queue, 'newest_first', loader);

      expect(result.triggered).toBe(false);
      expect(result.newItems).toHaveLength(0);
      expect(loader.loadBatch).not.toHaveBeenCalled();
    });

    it('triggers when remaining photos < threshold', async () => {
      const queue = makeQueue(15);
      const currentIndex = 10; // remaining = 15 - 11 = 4
      const newBatch = makeQueue(50);
      const loader = makeMockLoader(newBatch);

      const result = await checkAndPrefetch(currentIndex, queue, 'newest_first', loader);

      expect(result.triggered).toBe(true);
      expect(result.newItems).toHaveLength(50);
      expect(loader.loadBatch).toHaveBeenCalledWith(15, PREFETCH_BATCH_SIZE, 'newest_first');
    });

    it('triggers when remaining is exactly threshold - 1', async () => {
      // remaining = queue.length - (currentIndex + 1) = 9
      const queue = makeQueue(20);
      const currentIndex = 11; // remaining = 20 - 12 = 8
      const loader = makeMockLoader(makeQueue(50));

      const result = await checkAndPrefetch(currentIndex, queue, 'oldest_first', loader);

      expect(result.triggered).toBe(true);
      expect(loader.loadBatch).toHaveBeenCalledWith(20, PREFETCH_BATCH_SIZE, 'oldest_first');
    });

    it('does not trigger when remaining is exactly threshold', async () => {
      // remaining = queue.length - (currentIndex + 1) = 10
      const queue = makeQueue(20);
      const currentIndex = 9; // remaining = 20 - 10 = 10
      const loader = makeMockLoader();

      const result = await checkAndPrefetch(currentIndex, queue, 'newest_first', loader);

      expect(result.triggered).toBe(false);
      expect(loader.loadBatch).not.toHaveBeenCalled();
    });

    it('triggers when at the last photo in queue', async () => {
      const queue = makeQueue(5);
      const currentIndex = 4; // remaining = 5 - 5 = 0
      const loader = makeMockLoader(makeQueue(50));

      const result = await checkAndPrefetch(currentIndex, queue, 'newest_first', loader);

      expect(result.triggered).toBe(true);
      expect(loader.loadBatch).toHaveBeenCalledWith(5, PREFETCH_BATCH_SIZE, 'newest_first');
    });

    it('triggers when queue is empty', async () => {
      const queue: PhotoItem[] = [];
      const currentIndex = -1; // no photo viewed yet, remaining = 0 - 0 = 0
      const loader = makeMockLoader(makeQueue(50));

      const result = await checkAndPrefetch(currentIndex, queue, 'newest_first', loader);

      expect(result.triggered).toBe(true);
    });

    it('returns empty newItems when loader returns nothing', async () => {
      const queue = makeQueue(5);
      const currentIndex = 4;
      const loader = makeMockLoader([]); // gallery exhausted

      const result = await checkAndPrefetch(currentIndex, queue, 'newest_first', loader);

      expect(result.triggered).toBe(true);
      expect(result.newItems).toHaveLength(0);
    });

    it('passes correct offset (queue length) to loadBatch', async () => {
      const queue = makeQueue(73);
      const currentIndex = 70; // remaining = 73 - 71 = 2
      const loader = makeMockLoader(makeQueue(50));

      await checkAndPrefetch(currentIndex, queue, 'oldest_first', loader);

      expect(loader.loadBatch).toHaveBeenCalledWith(73, PREFETCH_BATCH_SIZE, 'oldest_first');
    });
  });
});
