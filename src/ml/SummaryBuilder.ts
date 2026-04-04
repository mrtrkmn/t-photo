// Photo Swipe Reviewer - Summary Builder
// Combines ML labels, face count, date/time, and location into a ≤15 word summary.

import type { SummaryResult } from '../types';

export interface SummaryInput {
  photoId: string;
  labels: string[];
  faceCount: number;
  dateTaken: Date | null;
  location: { latitude: number; longitude: number } | null;
}

const MAX_WORDS = 15;

/**
 * Format a Date into a short human-readable string like "Mar 5, 2024".
 */
export function formatDate(date: Date): string {
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

/**
 * Get time-of-day descriptor from a Date.
 */
export function getTimeOfDay(date: Date): string {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

/**
 * Build a face description phrase.
 */
export function describeFaces(faceCount: number): string {
  if (faceCount === 1) return '1 person';
  if (faceCount > 1) return `${faceCount} people`;
  return '';
}

/**
 * Truncate a summary to at most MAX_WORDS words.
 */
export function truncateToMaxWords(text: string): string {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= MAX_WORDS) return words.join(' ');
  return words.slice(0, MAX_WORDS).join(' ');
}

/**
 * Build a natural-language summary from ML labels, face count, date, and location.
 * Always returns a summary of ≤15 words.
 *
 * When ML analysis succeeds (labels or faces detected), source is 'ml'.
 * When ML fails or returns nothing, falls back to metadata-only summary
 * using date, time, and location. If no metadata at all, returns
 * "Photo from your library".
 */
export function buildSummary(input: SummaryInput): SummaryResult {
  const { photoId, labels, faceCount, dateTaken, location } = input;

  const hasLabels = labels.length > 0;
  const hasFaces = faceCount > 0;
  const hasML = hasLabels || hasFaces;
  const hasLocation = location !== null;
  const source: SummaryResult['source'] = hasML ? 'ml' : 'metadata_only';

  const parts: string[] = [];

  // Face description comes first if present
  if (hasFaces) {
    parts.push(describeFaces(faceCount));
  }

  // Add top labels (limit to keep summary short)
  if (hasLabels) {
    const topLabels = labels.slice(0, 3);
    if (hasFaces) {
      parts.push('with ' + topLabels.join(', '));
    } else {
      parts.push(topLabels.join(', '));
    }
  }

  // Metadata-only fallback: when ML produced nothing, build from date/time/location
  if (!hasML) {
    if (dateTaken || hasLocation) {
      const metaParts: string[] = ['Photo taken'];

      if (hasLocation) {
        metaParts.push('outdoors');
      }

      if (dateTaken) {
        metaParts.push('in the ' + getTimeOfDay(dateTaken));
        metaParts.push('on ' + formatDate(dateTaken));
      }

      const raw = metaParts.join(' ');
      return {
        photoId,
        summary: truncateToMaxWords(raw),
        labels,
        faceCount,
        source: 'metadata_only',
        generatedAt: new Date(),
      };
    }

    // No metadata at all
    return {
      photoId,
      summary: 'Photo from your library',
      labels,
      faceCount,
      source: 'metadata_only',
      generatedAt: new Date(),
    };
  }

  // ML path: add time-of-day and location context
  if (dateTaken) {
    const timeOfDay = getTimeOfDay(dateTaken);
    parts.push('in the ' + timeOfDay);
  }

  if (hasLocation && parts.length <= 3) {
    parts.push('outdoors');
  }

  // Add date if available and we have room
  if (dateTaken && parts.length <= 3) {
    parts.push('on ' + formatDate(dateTaken));
  }

  const raw = parts.join(' ');
  const summary = truncateToMaxWords(raw);

  return {
    photoId,
    summary,
    labels,
    faceCount,
    source,
    generatedAt: new Date(),
  };
}
