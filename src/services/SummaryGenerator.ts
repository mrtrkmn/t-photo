// Photo Swipe Reviewer - Summary Generator Service
// Orchestrates ML analysis → SummaryBuilder → persist to SummaryRepository.
// Runs async without blocking the swipe flow (fire-and-forget).

import type { PhotoItem, SummaryResult } from '../types';
import { analyzeImage } from '../ml/MLKitBridge';
import { buildSummary } from '../ml/SummaryBuilder';
import { saveSummary, getSummary as repoGetSummary } from '../persistence/SummaryRepository';

/**
 * Generate a summary for a photo by running ML analysis, building a
 * natural-language summary, and persisting it. If ML analysis fails,
 * falls back to a metadata-only summary.
 *
 * This function is designed to be called fire-and-forget so it never
 * throws — errors are caught and a metadata-only fallback is produced.
 */
export async function generateSummary(photo: PhotoItem): Promise<SummaryResult> {
  let labels: string[] = [];
  let faceCount = 0;

  try {
    const mlResult = await analyzeImage(photo.uri);
    labels = mlResult.labels;
    faceCount = mlResult.faceCount;
  } catch {
    // ML failure — fall through to metadata-only summary
  }

  const result = buildSummary({
    photoId: photo.id,
    labels,
    faceCount,
    dateTaken: photo.dateTaken,
    location: photo.location,
  });

  try {
    await saveSummary(result);
  } catch {
    // Persist failure — return the result anyway so callers still get it
  }

  return result;
}

/**
 * Retrieve a previously generated summary by photo ID.
 * Returns null if no summary exists for the given photo.
 */
export async function getSummary(photoId: string): Promise<SummaryResult | null> {
  return repoGetSummary(photoId);
}
