// Session completion detection logic for ReviewScreen.
// Extracted for testability (avoids JSX in unit tests).

import { markSessionComplete } from '../persistence/SessionRepository';

export interface SessionCompletionState {
  currentPhotoIndex: number;
  totalPhotos: number;
  keptCount: number;
  trashedCount: number;
  sessionId: string | null;
}

export interface SessionSummaryParams {
  totalReviewed: number;
  keptCount: number;
  trashedCount: number;
  sessionStartTime: number;
}

/**
 * Returns true when all photos in the session have been reviewed.
 */
export function isSessionComplete(state: SessionCompletionState): boolean {
  return (
    state.totalPhotos > 0 &&
    state.currentPhotoIndex >= state.totalPhotos &&
    state.sessionId !== null
  );
}

/**
 * Builds the route params for the SessionSummary screen.
 */
export function buildSummaryParams(
  state: SessionCompletionState,
  sessionStartTime: number,
): SessionSummaryParams {
  return {
    totalReviewed: state.keptCount + state.trashedCount,
    keptCount: state.keptCount,
    trashedCount: state.trashedCount,
    sessionStartTime,
  };
}

/**
 * Marks the session as complete in the database.
 * Best-effort — errors are swallowed since session state is already
 * persisted after each swipe.
 */
export async function completeSession(sessionId: string): Promise<void> {
  try {
    await markSessionComplete(sessionId);
  } catch {
    // Best-effort persistence
  }
}
