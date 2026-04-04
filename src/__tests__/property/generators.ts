/**
 * Shared fast-check arbitraries for Photo Swipe Reviewer property tests.
 */
import * as fc from 'fast-check';
import type {
  PhotoItem,
  SwipeAction,
  Settings,
  SortOrder,
} from '../../types';

// --- Primitive helpers ---

const arbitraryMimeType = fc.constantFrom(
  'image/jpeg',
  'image/png',
  'image/heic',
  'image/heif',
  'image/webp',
);

const arbitraryLocation = fc.record({
  latitude: fc.double({ min: -90, max: 90, noNaN: true }),
  longitude: fc.double({ min: -180, max: 180, noNaN: true }),
});

const arbitrarySortOrder: fc.Arbitrary<SortOrder> = fc.constantFrom(
  'newest_first' as const,
  'oldest_first' as const,
);

// --- Exported generators ---

/**
 * Random PhotoItem with valid fields.
 */
export const arbitraryPhotoItem: fc.Arbitrary<PhotoItem> = fc.record({
  id: fc.uuid(),
  uri: fc.webUrl(),
  thumbnailUri: fc.webUrl(),
  dateTaken: fc.option(fc.date(), { nil: null }),
  width: fc.integer({ min: 1, max: 10000 }),
  height: fc.integer({ min: 1, max: 10000 }),
  filePath: fc.stringMatching(/^\/[a-z0-9/_-]{1,80}\.(jpg|png|heic|webp)$/),
  fileSize: fc.integer({ min: 1, max: 100_000_000 }),
  mimeType: arbitraryMimeType,
  location: fc.option(arbitraryLocation, { nil: null }),
});

/**
 * Random SwipeAction: 'kept' or 'trashed'.
 */
export const arbitrarySwipeAction: fc.Arbitrary<SwipeAction> = fc.constantFrom(
  'kept' as const,
  'trashed' as const,
);

/**
 * Random sequence of swipe actions (array of {photoId, action} pairs).
 */
export const arbitrarySwipeSequence: fc.Arbitrary<
  { photoId: string; action: SwipeAction }[]
> = fc.array(
  fc.record({
    photoId: fc.uuid(),
    action: arbitrarySwipeAction,
  }),
  { minLength: 1, maxLength: 50 },
);

/**
 * Random ML Kit result: labels array, face count, with occasional failure cases.
 */
export const arbitraryMLResult: fc.Arbitrary<{
  labels: string[];
  faceCount: number;
  failed: boolean;
}> = fc.oneof(
  // Successful ML result
  fc.record({
    labels: fc.array(
      fc.constantFrom(
        'person',
        'dog',
        'cat',
        'beach',
        'sunset',
        'mountain',
        'food',
        'car',
        'tree',
        'building',
        'sky',
        'water',
        'flower',
        'selfie',
        'group',
      ),
      { minLength: 1, maxLength: 5 },
    ),
    faceCount: fc.integer({ min: 0, max: 20 }),
    failed: fc.constant(false),
  }),
  // ML failure case
  fc.record({
    labels: fc.constant([] as string[]),
    faceCount: fc.constant(0),
    failed: fc.constant(true),
  }),
);

/**
 * Random photo metadata: date, location, dimensions.
 */
export const arbitraryPhotoMetadata: fc.Arbitrary<{
  dateTaken: Date | null;
  location: { latitude: number; longitude: number } | null;
  width: number;
  height: number;
}> = fc.record({
  dateTaken: fc.option(fc.date(), { nil: null }),
  location: fc.option(arbitraryLocation, { nil: null }),
  width: fc.integer({ min: 1, max: 10000 }),
  height: fc.integer({ min: 1, max: 10000 }),
});

/**
 * Random valid settings combinations.
 */
export const arbitrarySettings: fc.Arbitrary<Settings> = fc.record({
  trashRetentionDays: fc.constantFrom(7 as const, 14 as const, 30 as const),
  sortOrder: arbitrarySortOrder,
  summaryDisplayDurationSeconds: fc.constantFrom(
    2 as const,
    3 as const,
    5 as const,
  ),
  onboardingCompleted: fc.boolean(),
  privacyNoticeAccepted: fc.boolean(),
});

/**
 * Random batch of photos with some corrupted entries.
 * Corrupted entries have empty id or fileSize of 0.
 */
export const arbitraryGalleryBatch: fc.Arbitrary<
  { photo: PhotoItem; corrupted: boolean }[]
> = fc.array(
  fc.record({
    photo: arbitraryPhotoItem,
    corrupted: fc.boolean(),
  }),
  { minLength: 0, maxLength: 100 },
);
