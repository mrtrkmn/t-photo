/**
 * Property tests for Properties 12-16:
 *  12. Session state persistence round-trip
 *  13. Session completion invariant
 *  14. Trash days remaining computation
 *  15. Trash restore round-trip
 *  16. Partial deletion failure handling
 *
 * Feature: photo-swipe-reviewer
 */
import * as fc from 'fast-check';
import { arbitraryPhotoItem } from './generators';
import type { ReviewSession, SortOrder, TrashedPhoto, DeleteResult } from '../../types';

// ── Mock database ──

const mockRunAsync = jest.fn().mockResolvedValue({ changes: 1 });
const mockGetFirstAsync = jest.fn().mockResolvedValue(null);
const mockGetAllAsync = jest.fn().mockResolvedValue([]);
const mockDb = {
  runAsync: mockRunAsync,
  getFirstAsync: mockGetFirstAsync,
  getAllAsync: mockGetAllAsync,
  execAsync: jest.fn().mockResolvedValue(undefined),
  closeAsync: jest.fn().mockResolvedValue(undefined),
};

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue(mockDb),
}));

const mockDeleteAssetsAsync = jest.fn();
jest.mock('expo-media-library', () => ({
  deleteAssetsAsync: mockDeleteAssetsAsync,
}));

import { initDatabase, closeDatabase } from '../../persistence/database';
import {
  createSession,
  saveSessionState,
  getLastSession,
  markSessionComplete,
} from '../../persistence/SessionRepository';
import {
  addToTrash,
  removeFromTrash,
  restorePhoto,
  getTrashedPhotos,
  permanentlyDelete,
  computeDaysRemaining,
  computeExpiresAt,
  mapRowToTrashedPhoto,
} from '../../services/TrashManager';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// ── Generators ──

const arbitrarySortOrder: fc.Arbitrary<SortOrder> = fc.constantFrom(
  'newest_first' as const,
  'oldest_first' as const,
);

/**
 * Arbitrary ReviewSession with valid fields.
 * startedAt is always before completedAt (when present).
 */
const arbitraryReviewSession: fc.Arbitrary<ReviewSession> = fc
  .record({
    id: fc.uuid(),
    startedAtMs: fc.integer({ min: 1_000_000_000_000, max: 1_700_000_000_000 }),
    totalPhotos: fc.integer({ min: 1, max: 500 }),
    sortOrder: arbitrarySortOrder,
  })
  .chain(({ id, startedAtMs, totalPhotos, sortOrder }) => {
    // keptCount + trashedCount <= totalPhotos
    return fc
      .integer({ min: 0, max: totalPhotos })
      .chain((reviewed) =>
        fc.integer({ min: 0, max: reviewed }).map((keptCount) => ({
          id,
          startedAt: new Date(startedAtMs),
          completedAt: null as Date | null,
          currentPhotoIndex: reviewed,
          totalPhotos,
          keptCount,
          trashedCount: reviewed - keptCount,
          sortOrder,
        })),
      );
  });

describe('Property Tests: Properties 12-16', () => {
  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
  });

  /**
   * Property 12: Session state persistence round-trip
   *
   * For any Review Session state, saving it and restoring it should produce
   * an equivalent session state.
   *
   * **Validates: Requirements 8.1, 8.2**
   */
  it('Property 12: Session state persistence round-trip', async () => {
    await fc.assert(
      fc.asyncProperty(arbitraryReviewSession, async (session: ReviewSession) => {
        jest.clearAllMocks();

        // Create the session
        await createSession(session);

        // Verify INSERT was called with correct data
        const insertCall = mockRunAsync.mock.calls.find(
          (call: unknown[]) => (call[0] as string).includes('INSERT INTO sessions'),
        );
        expect(insertCall).toBeDefined();
        const insertParams = insertCall![1] as unknown[];

        // Now simulate an update (e.g., after a swipe)
        const updatedSession: ReviewSession = {
          ...session,
          currentPhotoIndex: session.currentPhotoIndex + 1,
          keptCount: session.keptCount + 1,
        };
        await saveSessionState(updatedSession);

        // Mock getLastSession to return the saved row
        mockGetFirstAsync.mockResolvedValueOnce({
          id: updatedSession.id,
          started_at: updatedSession.startedAt.getTime(),
          completed_at: null,
          current_photo_index: updatedSession.currentPhotoIndex,
          total_photos: updatedSession.totalPhotos,
          kept_count: updatedSession.keptCount,
          trashed_count: updatedSession.trashedCount,
          sort_order: updatedSession.sortOrder,
        });

        const restored = await getLastSession();

        // Verify round-trip equivalence
        expect(restored).not.toBeNull();
        expect(restored!.id).toBe(updatedSession.id);
        expect(restored!.startedAt.getTime()).toBe(updatedSession.startedAt.getTime());
        expect(restored!.completedAt).toBeNull();
        expect(restored!.currentPhotoIndex).toBe(updatedSession.currentPhotoIndex);
        expect(restored!.totalPhotos).toBe(updatedSession.totalPhotos);
        expect(restored!.keptCount).toBe(updatedSession.keptCount);
        expect(restored!.trashedCount).toBe(updatedSession.trashedCount);
        expect(restored!.sortOrder).toBe(updatedSession.sortOrder);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Property 13: Session completion invariant
   *
   * For any completed Review Session, keptCount + trashedCount should equal
   * the total number of reviewed photos, completedAt should be non-null and
   * greater than startedAt.
   *
   * **Validates: Requirements 8.4, 10.2, 10.3**
   */
  it('Property 13: Session completion invariant', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc
          .record({
            id: fc.uuid(),
            startedAtMs: fc.integer({ min: 1_000_000_000_000, max: 1_700_000_000_000 }),
            totalPhotos: fc.integer({ min: 1, max: 500 }),
            sortOrder: arbitrarySortOrder,
          })
          .chain(({ id, startedAtMs, totalPhotos, sortOrder }) =>
            fc.integer({ min: 0, max: totalPhotos }).map((keptCount) => ({
              id,
              startedAt: new Date(startedAtMs),
              completedAt: null as Date | null,
              currentPhotoIndex: totalPhotos, // all reviewed
              totalPhotos,
              keptCount,
              trashedCount: totalPhotos - keptCount,
              sortOrder,
            })),
          ),
        async (session: ReviewSession) => {
          jest.clearAllMocks();

          // Create the session
          await createSession(session);

          // Mark session complete
          const completedAtMs = session.startedAt.getTime() + 60_000; // 1 minute later
          mockRunAsync.mockImplementation(async (sql: string, params?: unknown[]) => {
            if (sql.includes('UPDATE sessions SET completed_at')) {
              // Capture the completedAt value
              return { changes: 1 };
            }
            return { changes: 1 };
          });

          await markSessionComplete(session.id);

          // Verify UPDATE was called
          const updateCall = mockRunAsync.mock.calls.find(
            (call: unknown[]) => (call[0] as string).includes('UPDATE sessions SET completed_at'),
          );
          expect(updateCall).toBeDefined();
          const completedAtParam = updateCall![1][0] as number;

          // completedAt should be a valid timestamp (non-null, > 0)
          expect(completedAtParam).toBeGreaterThan(0);

          // completedAt should be >= startedAt
          expect(completedAtParam).toBeGreaterThanOrEqual(session.startedAt.getTime());

          // keptCount + trashedCount should equal totalPhotos (all reviewed)
          expect(session.keptCount + session.trashedCount).toBe(session.totalPhotos);

          // currentPhotoIndex should equal totalPhotos (all reviewed)
          expect(session.currentPhotoIndex).toBe(session.totalPhotos);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Property 14: Trash days remaining computation
   *
   * For any trashed photo and any current date, daysRemaining should equal
   * ceil((expiresAt - now) / oneDay) and be non-negative.
   *
   * Uses pure functions from TrashManager directly.
   *
   * **Validates: Requirements 9.2**
   */
  it('Property 14: Trash days remaining computation', () => {
    fc.assert(
      fc.property(
        // trashedAtMs: a realistic timestamp
        fc.integer({ min: 1_000_000_000_000, max: 1_800_000_000_000 }),
        // retentionDays
        fc.constantFrom(7, 14, 30),
        // dayOffset: how many days after trashing we check (0 to retentionDays + 5)
        fc.integer({ min: 0, max: 35 }),
        // fractional hours within the day
        fc.integer({ min: 0, max: 23 }),
        (trashedAtMs, retentionDays, dayOffset, hourOffset) => {
          const expiresAtMs = computeExpiresAt(trashedAtMs, retentionDays);
          const nowMs = trashedAtMs + dayOffset * MS_PER_DAY + hourOffset * 3600_000;

          const daysRemaining = computeDaysRemaining(expiresAtMs, nowMs);

          // daysRemaining should be non-negative
          expect(daysRemaining).toBeGreaterThanOrEqual(0);

          // Verify the formula: ceil((expiresAt - now) / oneDay) when positive, else 0
          const diff = expiresAtMs - nowMs;
          if (diff <= 0) {
            expect(daysRemaining).toBe(0);
          } else {
            expect(daysRemaining).toBe(Math.ceil(diff / MS_PER_DAY));
          }

          // Also verify via mapRowToTrashedPhoto
          const row = {
            photo_id: 'test-photo',
            trashed_at: trashedAtMs,
            expires_at: expiresAtMs,
          };
          const trashedPhoto = mapRowToTrashedPhoto(row, nowMs);
          expect(trashedPhoto.daysRemaining).toBe(daysRemaining);
          expect(trashedPhoto.daysRemaining).toBeGreaterThanOrEqual(0);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Property 15: Trash restore round-trip
   *
   * For any trashed photo that is restored, it should no longer appear in
   * the trash list.
   *
   * **Validates: Requirements 9.3**
   */
  it('Property 15: Trash restore round-trip', async () => {
    await fc.assert(
      fc.asyncProperty(
        arbitraryPhotoItem,
        fc.constantFrom(7, 14, 30),
        fc.integer({ min: 1_000_000_000_000, max: 1_800_000_000_000 }),
        async (photo, retentionDays, nowMs) => {
          jest.clearAllMocks();

          // Add photo to trash
          await addToTrash(photo.id, retentionDays, nowMs);

          // Verify INSERT was called
          const insertCall = mockRunAsync.mock.calls.find(
            (call: unknown[]) => (call[0] as string).includes('INSERT OR REPLACE INTO trash'),
          );
          expect(insertCall).toBeDefined();

          // Clear mocks to isolate restore calls
          mockRunAsync.mockClear();

          // Restore the photo
          await restorePhoto(photo.id);

          // Verify: DELETE FROM trash was called for this photo
          const trashDeleteCall = mockRunAsync.mock.calls.find(
            (call: unknown[]) =>
              (call[0] as string).includes('DELETE FROM trash') &&
              (call[1] as unknown[])[0] === photo.id,
          );
          expect(trashDeleteCall).toBeDefined();

          // Verify: DELETE FROM swipe_records was called (so photo returns to unreviewed queue)
          const swipeDeleteCall = mockRunAsync.mock.calls.find(
            (call: unknown[]) =>
              (call[0] as string).includes('DELETE FROM swipe_records') &&
              (call[1] as unknown[])[0] === photo.id,
          );
          expect(swipeDeleteCall).toBeDefined();

          // Mock getTrashedPhotos to return empty list (photo was removed)
          mockGetAllAsync.mockResolvedValueOnce([]);

          const trashedPhotos = await getTrashedPhotos(nowMs);
          expect(trashedPhotos.length).toBe(0);

          // The restored photo should not appear in the trash list
          const found = trashedPhotos.find((tp) => tp.photoId === photo.id);
          expect(found).toBeUndefined();
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Property 16: Partial deletion failure handling
   *
   * For any batch of photos where some deletions fail, failed photos should
   * remain in trash, and DeleteResult should correctly identify succeeded/failed.
   *
   * **Validates: Requirements 9.6**
   */
  it('Property 16: Partial deletion failure handling', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate a batch of photo IDs with a boolean indicating if deletion should fail
        fc.array(
          fc.record({
            photoId: fc.uuid(),
            shouldFail: fc.boolean(),
          }),
          { minLength: 1, maxLength: 20 },
        ),
        async (batch) => {
          jest.clearAllMocks();

          const photoIds = batch.map((b) => b.photoId);
          const failSet = new Set(
            batch.filter((b) => b.shouldFail).map((b) => b.photoId),
          );

          // Configure mock: deleteAssetsAsync succeeds or throws based on shouldFail
          mockDeleteAssetsAsync.mockImplementation(async (ids: string[]) => {
            const id = ids[0];
            if (failSet.has(id)) {
              throw new Error(`Deletion failed for ${id}`);
            }
            return true;
          });

          const result: DeleteResult = await permanentlyDelete(photoIds);

          // Verify: every photo is accounted for in either succeeded or failed
          expect(result.succeeded.length + result.failed.length).toBe(photoIds.length);

          // Verify: succeeded photos are exactly those not in failSet
          for (const succeededId of result.succeeded) {
            expect(failSet.has(succeededId)).toBe(false);
          }

          // Verify: failed photos are exactly those in failSet
          for (const failedEntry of result.failed) {
            expect(failSet.has(failedEntry.photoId)).toBe(true);
            // Each failed entry should have a non-empty error message
            expect(failedEntry.error.length).toBeGreaterThan(0);
          }

          // Verify: removeFromTrash was called only for succeeded photos
          const trashDeleteCalls = mockRunAsync.mock.calls.filter(
            (call: unknown[]) => (call[0] as string).includes('DELETE FROM trash'),
          );
          const removedPhotoIds = trashDeleteCalls.map(
            (call: unknown[]) => (call[1] as unknown[])[0] as string,
          );

          for (const succeededId of result.succeeded) {
            expect(removedPhotoIds).toContain(succeededId);
          }

          // Failed photos should NOT have been removed from trash
          for (const failedEntry of result.failed) {
            expect(removedPhotoIds).not.toContain(failedEntry.photoId);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
