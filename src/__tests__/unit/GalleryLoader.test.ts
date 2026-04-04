import * as MediaLibrary from 'expo-media-library';
import {
  isValidAsset,
  isSupportedExtension,
  inferMimeType,
  assetToPhotoItem,
  loadBatch,
  getTotalCount,
  getSkippedCount,
  resetSkippedCount,
} from '../../services/GalleryLoader';

// Mock expo-media-library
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

function makeAsset(overrides: Partial<MediaLibrary.Asset> = {}): MediaLibrary.Asset {
  return {
    id: 'asset-1',
    filename: 'photo.jpg',
    uri: 'file:///photos/photo.jpg',
    mediaType: 'photo' as MediaLibrary.MediaTypeValue,
    width: 1920,
    height: 1080,
    creationTime: Date.now(),
    modificationTime: Date.now(),
    duration: 0,
    ...overrides,
  };
}

describe('GalleryLoader', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetSkippedCount();
  });

  describe('isSupportedExtension', () => {
    it('returns true for JPEG files', () => {
      expect(isSupportedExtension('photo.jpg')).toBe(true);
      expect(isSupportedExtension('photo.jpeg')).toBe(true);
    });

    it('returns true for PNG files', () => {
      expect(isSupportedExtension('image.png')).toBe(true);
    });

    it('returns true for HEIC/HEIF files', () => {
      expect(isSupportedExtension('photo.heic')).toBe(true);
      expect(isSupportedExtension('photo.heif')).toBe(true);
    });

    it('returns true for WebP files', () => {
      expect(isSupportedExtension('photo.webp')).toBe(true);
    });

    it('returns false for unsupported formats', () => {
      expect(isSupportedExtension('video.mp4')).toBe(false);
      expect(isSupportedExtension('doc.pdf')).toBe(false);
      expect(isSupportedExtension('image.gif')).toBe(false);
      expect(isSupportedExtension('image.bmp')).toBe(false);
    });

    it('is case-insensitive', () => {
      expect(isSupportedExtension('PHOTO.JPG')).toBe(true);
      expect(isSupportedExtension('Photo.PNG')).toBe(true);
    });
  });

  describe('inferMimeType', () => {
    it('returns correct MIME type for known extensions', () => {
      expect(inferMimeType('photo.jpg')).toBe('image/jpeg');
      expect(inferMimeType('photo.png')).toBe('image/png');
      expect(inferMimeType('photo.heic')).toBe('image/heic');
      expect(inferMimeType('photo.webp')).toBe('image/webp');
    });

    it('returns application/octet-stream for unknown extensions', () => {
      expect(inferMimeType('file.xyz')).toBe('application/octet-stream');
    });
  });

  describe('isValidAsset', () => {
    it('accepts a valid photo asset with supported extension', () => {
      expect(isValidAsset(makeAsset())).toBe(true);
    });

    it('rejects video assets', () => {
      expect(isValidAsset(makeAsset({ mediaType: 'video' }))).toBe(false);
    });

    it('rejects assets with empty URI', () => {
      expect(isValidAsset(makeAsset({ uri: '' }))).toBe(false);
    });

    it('rejects assets with zero width', () => {
      expect(isValidAsset(makeAsset({ width: 0 }))).toBe(false);
    });

    it('rejects assets with zero height', () => {
      expect(isValidAsset(makeAsset({ height: 0 }))).toBe(false);
    });

    it('rejects assets with unsupported extension', () => {
      expect(isValidAsset(makeAsset({ filename: 'video.mp4' }))).toBe(false);
    });

    it('accepts photo assets without extension in filename', () => {
      expect(isValidAsset(makeAsset({ filename: 'noextension' }))).toBe(true);
    });
  });

  describe('assetToPhotoItem', () => {
    it('converts a valid asset to PhotoItem', () => {
      const now = Date.now();
      const asset = makeAsset({ creationTime: now });
      const item = assetToPhotoItem(asset);

      expect(item.id).toBe('asset-1');
      expect(item.uri).toBe('file:///photos/photo.jpg');
      expect(item.width).toBe(1920);
      expect(item.height).toBe(1080);
      expect(item.mimeType).toBe('image/jpeg');
      expect(item.dateTaken).toEqual(new Date(now));
      expect(item.location).toBeNull();
    });

    it('sets dateTaken to null when creationTime is 0', () => {
      const asset = makeAsset({ creationTime: 0 });
      const item = assetToPhotoItem(asset);
      expect(item.dateTaken).toBeNull();
    });
  });

  describe('loadBatch', () => {
    it('returns up to limit valid photos', async () => {
      const assets = Array.from({ length: 50 }, (_, i) =>
        makeAsset({ id: `asset-${i}`, filename: `photo${i}.jpg` }),
      );
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets,
        endCursor: 'cursor-50',
        hasNextPage: true,
        totalCount: 200,
      });

      const result = await loadBatch(0, 50, 'newest_first');
      expect(result).toHaveLength(50);
      expect(result[0].id).toBe('asset-0');
    });

    it('skips invalid assets and tracks skip count', async () => {
      const assets = [
        makeAsset({ id: 'valid-1', filename: 'photo1.jpg' }),
        makeAsset({ id: 'invalid-1', filename: 'video.mp4' }), // unsupported
        makeAsset({ id: 'invalid-2', width: 0 }), // corrupted
        makeAsset({ id: 'valid-2', filename: 'photo2.png' }),
      ];
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets,
        endCursor: 'cursor-4',
        hasNextPage: false,
        totalCount: 4,
      });

      const result = await loadBatch(0, 50, 'newest_first');
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('valid-1');
      expect(result[1].id).toBe('valid-2');
      expect(getSkippedCount()).toBe(2);
    });

    it('returns empty array when no more assets', async () => {
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets: [],
        endCursor: '',
        hasNextPage: false,
        totalCount: 0,
      });

      const result = await loadBatch(0, 50, 'newest_first');
      expect(result).toHaveLength(0);
    });

    it('uses ascending sort for oldest_first', async () => {
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets: [makeAsset()],
        endCursor: 'c1',
        hasNextPage: false,
        totalCount: 1,
      });

      await loadBatch(0, 50, 'oldest_first');

      const callArgs = (MediaLibrary.getAssetsAsync as jest.Mock).mock.calls[0][0];
      // sortBy should be [['creationTime', true]] for ascending
      expect(callArgs.sortBy).toEqual([['creationTime', true]]);
    });

    it('uses descending sort for newest_first', async () => {
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets: [makeAsset()],
        endCursor: 'c1',
        hasNextPage: false,
        totalCount: 1,
      });

      await loadBatch(0, 50, 'newest_first');

      const callArgs = (MediaLibrary.getAssetsAsync as jest.Mock).mock.calls[0][0];
      // sortBy should be [['creationTime', false]] for descending
      expect(callArgs.sortBy).toEqual([['creationTime', false]]);
    });
  });

  describe('getTotalCount', () => {
    it('returns total count from media library', async () => {
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets: [],
        endCursor: '',
        hasNextPage: false,
        totalCount: 1234,
      });

      const count = await getTotalCount();
      expect(count).toBe(1234);
    });
  });

  describe('getSkippedCount', () => {
    it('starts at 0', () => {
      expect(getSkippedCount()).toBe(0);
    });

    it('resets to 0 after resetSkippedCount', async () => {
      // Load a batch with invalid assets to increment skip count
      (MediaLibrary.getAssetsAsync as jest.Mock).mockResolvedValueOnce({
        assets: [makeAsset({ width: 0 })],
        endCursor: '',
        hasNextPage: false,
        totalCount: 1,
      });
      await loadBatch(0, 50, 'newest_first');
      expect(getSkippedCount()).toBeGreaterThan(0);

      resetSkippedCount();
      expect(getSkippedCount()).toBe(0);
    });
  });
});
