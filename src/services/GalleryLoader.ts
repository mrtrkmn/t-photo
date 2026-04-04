// Photo Swipe Reviewer - Gallery Loader Service
// Loads photo metadata from device gallery using expo-media-library
// Supports paginated batch loading, date-based sorting, and corrupted/unsupported file skipping

import * as MediaLibrary from 'expo-media-library';
import { PhotoItem, SortOrder } from '../types';

/** File extensions mapped to MIME types for supported formats (JPEG, PNG, HEIC, HEIF, WebP) */
const EXTENSION_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.webp': 'image/webp',
};

/**
 * Determines if a file extension maps to a supported MIME type.
 */
export function isSupportedExtension(filename: string): boolean {
  const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  return ext in EXTENSION_TO_MIME;
}

/**
 * Infers MIME type from filename extension when the asset doesn't provide one.
 */
export function inferMimeType(filename: string): string {
  const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  return EXTENSION_TO_MIME[ext] ?? 'application/octet-stream';
}

/**
 * Checks whether a media library asset is a valid, supported photo.
 * Returns false for corrupted, unsupported, or incomplete assets.
 */
export function isValidAsset(asset: MediaLibrary.Asset): boolean {
  // Must be a photo media type
  if (asset.mediaType !== MediaLibrary.MediaType.photo) {
    return false;
  }

  // Must have a non-empty URI
  if (!asset.uri) {
    return false;
  }

  // Must have positive dimensions (corrupted files often have 0x0)
  if (!asset.width || asset.width <= 0 || !asset.height || asset.height <= 0) {
    return false;
  }

  // Check MIME type or fall back to extension-based detection
  const filename = asset.filename ?? '';
  if (asset.mediaType === MediaLibrary.MediaType.photo) {
    // If we can determine MIME from filename, check it
    if (filename && filename.includes('.')) {
      return isSupportedExtension(filename);
    }
    // If no filename/extension info, accept photos by default (platform already filtered)
    return true;
  }

  return false;
}

/**
 * Converts an expo-media-library Asset into our app's PhotoItem type.
 *
 * Note: The base Asset type does not include `location` or `exif` data.
 * Location is only available via `getAssetInfoAsync()` (AssetInfo type).
 * We set location to null here; it can be fetched on-demand for summary generation.
 */
export function assetToPhotoItem(asset: MediaLibrary.Asset): PhotoItem {
  const filename = asset.filename ?? '';
  const mimeType = filename.includes('.')
    ? inferMimeType(filename)
    : 'image/jpeg'; // default for photos without extension info

  return {
    id: asset.id,
    uri: asset.uri,
    thumbnailUri: asset.uri, // expo-media-library provides the same URI; ImageCache handles sizing
    dateTaken: asset.creationTime ? new Date(asset.creationTime) : null,
    width: asset.width,
    height: asset.height,
    filePath: asset.uri,
    fileSize: 0, // expo-media-library Asset doesn't expose fileSize; populated later if needed
    mimeType,
    location: null, // Location requires getAssetInfoAsync(); fetched on-demand for summaries
  };
}

/** Tracks the number of skipped (corrupted/unsupported) files across all batches */
let skippedCount = 0;

/**
 * Resets the skipped count. Useful when starting a new session.
 */
export function resetSkippedCount(): void {
  skippedCount = 0;
}

/**
 * Loads a batch of photo metadata from the device gallery.
 *
 * Uses expo-media-library's getAssetsAsync with pagination. Fetches more assets
 * than requested to account for skipped files, ensuring the returned batch is
 * as close to `limit` as possible.
 *
 * @param offset - Number of valid items already loaded (used to calculate page cursor)
 * @param limit - Maximum number of valid PhotoItems to return (default 50)
 * @param sortOrder - Sort direction by date taken
 * @returns Array of valid PhotoItems, up to `limit` items
 */
export async function loadBatch(
  offset: number,
  limit: number,
  sortOrder: SortOrder,
): Promise<PhotoItem[]> {
  const sortDirection =
    sortOrder === 'newest_first'
      ? MediaLibrary.SortBy.creationTime
      : MediaLibrary.SortBy.creationTime;

  const ascending = sortOrder === 'oldest_first';

  // We may need to fetch more than `limit` assets to fill the batch after filtering
  const fetchSize = Math.max(limit, 50);
  let collected: PhotoItem[] = [];
  let cursor: string | undefined;
  let hasMore = true;

  // Calculate how many raw assets to skip for the offset.
  // We use getAssetsAsync with `after` cursor for pagination.
  // For the first call at a given offset, we page through to find the right starting point.
  if (offset > 0) {
    // Fetch assets up to the offset to get the cursor
    let skipped = 0;
    let pageCursor: string | undefined;
    while (skipped < offset + skippedCount) {
      const remaining = offset + skippedCount - skipped;
      const pageSize = Math.min(remaining, 100);
      const page = await MediaLibrary.getAssetsAsync({
        mediaType: MediaLibrary.MediaType.photo,
        sortBy: [[sortDirection, ascending]],
        first: pageSize,
        ...(pageCursor ? { after: pageCursor } : {}),
      });
      skipped += page.assets.length;
      pageCursor = page.endCursor;
      if (!page.hasNextPage) {
        hasMore = false;
        break;
      }
    }
    cursor = pageCursor;
  }

  if (!hasMore && offset > 0) {
    return [];
  }

  // Fetch assets starting from cursor, filtering invalid ones
  while (collected.length < limit && hasMore) {
    const page = await MediaLibrary.getAssetsAsync({
      mediaType: MediaLibrary.MediaType.photo,
      sortBy: [[sortDirection, ascending]],
      first: fetchSize,
      ...(cursor ? { after: cursor } : {}),
    });

    for (const asset of page.assets) {
      if (collected.length >= limit) break;

      if (isValidAsset(asset)) {
        collected.push(assetToPhotoItem(asset));
      } else {
        skippedCount++;
      }
    }

    cursor = page.endCursor;
    hasMore = page.hasNextPage;
  }

  return collected;
}

/**
 * Returns the total number of photos in the device gallery.
 * This includes all photos (even ones that may be skipped during loading).
 */
export async function getTotalCount(): Promise<number> {
  const result = await MediaLibrary.getAssetsAsync({
    mediaType: MediaLibrary.MediaType.photo,
    first: 0,
  });
  return result.totalCount;
}

/**
 * Returns the number of files skipped due to corruption or unsupported format.
 */
export function getSkippedCount(): number {
  return skippedCount;
}

/**
 * GalleryLoader object matching the interface from the design doc.
 */
const GalleryLoader = {
  loadBatch,
  getTotalCount,
  getSkippedCount,
  resetSkippedCount,
};

export default GalleryLoader;
