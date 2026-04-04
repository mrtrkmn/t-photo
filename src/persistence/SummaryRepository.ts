// Photo Swipe Reviewer - Summary Repository
// CRUD operations for the summaries table
import { getDatabase } from './database';
import type { SummaryResult } from '../types';

/**
 * Save a SummaryResult to the summaries table.
 * Uses INSERT OR REPLACE to handle re-generation for the same photo.
 */
export async function saveSummary(result: SummaryResult): Promise<void> {
  const db = getDatabase();
  await db.runAsync(
    'INSERT OR REPLACE INTO summaries (photo_id, summary, labels, face_count, source, generated_at) VALUES (?, ?, ?, ?, ?, ?)',
    [
      result.photoId,
      result.summary,
      JSON.stringify(result.labels),
      result.faceCount,
      result.source,
      result.generatedAt.getTime(),
    ],
  );
}

/**
 * Retrieve a SummaryResult by photoId, or null if not found.
 */
export async function getSummary(photoId: string): Promise<SummaryResult | null> {
  const db = getDatabase();
  const row = await db.getFirstAsync<{
    photo_id: string;
    summary: string;
    labels: string;
    face_count: number;
    source: string;
    generated_at: number;
  }>('SELECT * FROM summaries WHERE photo_id = ?', [photoId]);

  if (!row) return null;

  return {
    photoId: row.photo_id,
    summary: row.summary,
    labels: JSON.parse(row.labels),
    faceCount: row.face_count,
    source: row.source as SummaryResult['source'],
    generatedAt: new Date(row.generated_at),
  };
}

/**
 * Delete a summary by photoId (used for undo support when a kept photo is undone).
 */
export async function deleteSummary(photoId: string): Promise<void> {
  const db = getDatabase();
  await db.runAsync('DELETE FROM summaries WHERE photo_id = ?', [photoId]);
}
