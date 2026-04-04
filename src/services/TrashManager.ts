// Photo Swipe Reviewer - Trash Manager Service
import { getDatabase } from '../persistence/database';
import { deleteSwipeRecordByPhotoId } from '../persistence/SwipeRepository';
import type { TrashedPhoto, DeleteResult } from '../types';
import * as MediaLibrary from 'expo-media-library';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// ── Pure logic functions (exported for testability) ──

/**
 * Computes the expiration timestamp given a trashed-at time and retention days.
 */
export function computeExpiresAt(trashedAtMs: number, retentionDays: number): number {
  return trashedAtMs + retentionDays * MS_PER_DAY;
}

/**
 * Computes the number of days remaining before a trashed photo expires.
 * Returns 0 if already expired.
 */
export function computeDaysRemaining(expiresAtMs: number, nowMs: number): number {
  const diff = expiresAtMs - nowMs;
  if (diff <= 0) return 0;
  return Math.ceil(diff / MS_PER_DAY);
}

/**
 * Maps a raw database row to a TrashedPhoto object.
 */
export function mapRowToTrashedPhoto(
  row: { photo_id: string; trashed_at: number; expires_at: number },
  nowMs: number,
): TrashedPhoto {
  return {
    photoId: row.photo_id,
    trashedAt: new Date(row.trashed_at),
    expiresAt: new Date(row.expires_at),
    daysRemaining: computeDaysRemaining(row.expires_at, nowMs),
  };
}

// ── Service functions ──

/**
 * Adds a photo to the trash table with computed expiresAt.
 * Uses INSERT OR REPLACE so re-trashing a photo updates the timestamps.
 */
export async function addToTrash(
  photoId: string,
  retentionDays: number = 30,
  nowMs: number = Date.now(),
): Promise<void> {
  const db = getDatabase();
  const trashedAt = nowMs;
  const expiresAt = computeExpiresAt(trashedAt, retentionDays);

  await db.runAsync(
    'INSERT OR REPLACE INTO trash (photo_id, trashed_at, expires_at) VALUES (?, ?, ?)',
    [photoId, trashedAt, expiresAt],
  );
}

/**
 * Removes a photo from the trash table.
 */
export async function removeFromTrash(photoId: string): Promise<void> {
  const db = getDatabase();
  await db.runAsync('DELETE FROM trash WHERE photo_id = ?', [photoId]);
}

/**
 * Restores a photo by removing it from trash and deleting its swipe record
 * so it appears back in the unreviewed queue.
 */
export async function restorePhoto(photoId: string): Promise<void> {
  await removeFromTrash(photoId);
  await deleteSwipeRecordByPhotoId(photoId);
}

/**
 * Returns all trashed photos with computed daysRemaining.
 */
export async function getTrashedPhotos(nowMs: number = Date.now()): Promise<TrashedPhoto[]> {
  const db = getDatabase();
  const rows = await db.getAllAsync<{
    photo_id: string;
    trashed_at: number;
    expires_at: number;
  }>('SELECT photo_id, trashed_at, expires_at FROM trash ORDER BY trashed_at DESC');

  return rows.map((row) => mapRowToTrashedPhoto(row, nowMs));
}

/**
 * Deletes all expired entries from the trash table.
 * Returns the number of entries purged.
 */
export async function purgeExpired(nowMs: number = Date.now()): Promise<number> {
  const db = getDatabase();
  const result = await db.runAsync('DELETE FROM trash WHERE expires_at <= ?', [nowMs]);
  return result.changes;
}

/**
 * Permanently deletes photos from the device using MediaLibrary.
 * Returns a DeleteResult with succeeded and failed arrays.
 */
export async function permanentlyDelete(photoIds: string[]): Promise<DeleteResult> {
  const succeeded: string[] = [];
  const failed: { photoId: string; error: string }[] = [];

  for (const photoId of photoIds) {
    try {
      await MediaLibrary.deleteAssetsAsync([photoId]);
      await removeFromTrash(photoId);
      succeeded.push(photoId);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      failed.push({ photoId, error: message });
    }
  }

  return { succeeded, failed };
}
