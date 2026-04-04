/**
 * Validates that each shared generator produces structurally valid data.
 */
import * as fc from 'fast-check';
import {
  arbitraryPhotoItem,
  arbitrarySwipeAction,
  arbitrarySwipeSequence,
  arbitraryMLResult,
  arbitraryPhotoMetadata,
  arbitrarySettings,
  arbitraryGalleryBatch,
} from './generators';

describe('Shared property-test generators', () => {
  it('arbitraryPhotoItem produces valid PhotoItem', () => {
    fc.assert(
      fc.property(arbitraryPhotoItem, (photo) => {
        expect(typeof photo.id).toBe('string');
        expect(photo.id.length).toBeGreaterThan(0);
        expect(typeof photo.uri).toBe('string');
        expect(typeof photo.thumbnailUri).toBe('string');
        expect(photo.width).toBeGreaterThanOrEqual(1);
        expect(photo.height).toBeGreaterThanOrEqual(1);
        expect(photo.fileSize).toBeGreaterThanOrEqual(1);
        expect(typeof photo.filePath).toBe('string');
        expect([
          'image/jpeg',
          'image/png',
          'image/heic',
          'image/heif',
          'image/webp',
        ]).toContain(photo.mimeType);
        if (photo.dateTaken !== null) {
          expect(photo.dateTaken).toBeInstanceOf(Date);
        }
        if (photo.location !== null) {
          expect(photo.location.latitude).toBeGreaterThanOrEqual(-90);
          expect(photo.location.latitude).toBeLessThanOrEqual(90);
          expect(photo.location.longitude).toBeGreaterThanOrEqual(-180);
          expect(photo.location.longitude).toBeLessThanOrEqual(180);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('arbitrarySwipeAction produces kept or trashed', () => {
    fc.assert(
      fc.property(arbitrarySwipeAction, (action) => {
        expect(['kept', 'trashed']).toContain(action);
      }),
      { numRuns: 100 },
    );
  });

  it('arbitrarySwipeSequence produces non-empty array of valid pairs', () => {
    fc.assert(
      fc.property(arbitrarySwipeSequence, (seq) => {
        expect(seq.length).toBeGreaterThanOrEqual(1);
        for (const entry of seq) {
          expect(typeof entry.photoId).toBe('string');
          expect(['kept', 'trashed']).toContain(entry.action);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('arbitraryMLResult produces valid ML results or failure', () => {
    fc.assert(
      fc.property(arbitraryMLResult, (result) => {
        expect(Array.isArray(result.labels)).toBe(true);
        expect(typeof result.faceCount).toBe('number');
        expect(typeof result.failed).toBe('boolean');
        if (result.failed) {
          expect(result.labels).toHaveLength(0);
          expect(result.faceCount).toBe(0);
        } else {
          expect(result.labels.length).toBeGreaterThanOrEqual(1);
          expect(result.faceCount).toBeGreaterThanOrEqual(0);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('arbitraryPhotoMetadata produces valid metadata', () => {
    fc.assert(
      fc.property(arbitraryPhotoMetadata, (meta) => {
        if (meta.dateTaken !== null) {
          expect(meta.dateTaken).toBeInstanceOf(Date);
        }
        if (meta.location !== null) {
          expect(meta.location.latitude).toBeGreaterThanOrEqual(-90);
          expect(meta.location.latitude).toBeLessThanOrEqual(90);
          expect(meta.location.longitude).toBeGreaterThanOrEqual(-180);
          expect(meta.location.longitude).toBeLessThanOrEqual(180);
        }
        expect(meta.width).toBeGreaterThanOrEqual(1);
        expect(meta.height).toBeGreaterThanOrEqual(1);
      }),
      { numRuns: 100 },
    );
  });

  it('arbitrarySettings produces valid settings', () => {
    fc.assert(
      fc.property(arbitrarySettings, (settings) => {
        expect([7, 14, 30]).toContain(settings.trashRetentionDays);
        expect(['newest_first', 'oldest_first']).toContain(settings.sortOrder);
        expect([2, 3, 5]).toContain(settings.summaryDisplayDurationSeconds);
        expect(typeof settings.onboardingCompleted).toBe('boolean');
        expect(typeof settings.privacyNoticeAccepted).toBe('boolean');
      }),
      { numRuns: 100 },
    );
  });

  it('arbitraryGalleryBatch produces array of photo/corrupted pairs', () => {
    fc.assert(
      fc.property(arbitraryGalleryBatch, (batch) => {
        expect(Array.isArray(batch)).toBe(true);
        for (const entry of batch) {
          expect(typeof entry.corrupted).toBe('boolean');
          expect(typeof entry.photo.id).toBe('string');
          expect(typeof entry.photo.uri).toBe('string');
        }
      }),
      { numRuns: 100 },
    );
  });
});
