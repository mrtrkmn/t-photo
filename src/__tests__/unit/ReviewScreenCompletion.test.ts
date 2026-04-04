/**
 * Unit tests for ReviewScreen session completion detection logic.
 * Validates: Requirements 8.4, 10.3
 *
 * When currentPhotoIndex reaches totalPhotos (and totalPhotos > 0),
 * the session should be marked complete and navigation should go to SessionSummary.
 */

const mockMarkSessionComplete = jest.fn().mockResolvedValue(undefined);
jest.mock('../../persistence/SessionRepository', () => ({
  markSessionComplete: (...args: unknown[]) => mockMarkSessionComplete(...args),
}));

import {
  isSessionComplete,
  buildSummaryParams,
  completeSession,
  type SessionCompletionState,
} from '../../screens/ReviewScreen.logic';

function makeState(overrides?: Partial<SessionCompletionState>): SessionCompletionState {
  return {
    currentPhotoIndex: 0,
    totalPhotos: 10,
    keptCount: 0,
    trashedCount: 0,
    sessionId: 'sess-1',
    ...overrides,
  };
}

describe('isSessionComplete', () => {
  it('returns true when currentPhotoIndex equals totalPhotos', () => {
    const state = makeState({ currentPhotoIndex: 10, totalPhotos: 10 });
    expect(isSessionComplete(state)).toBe(true);
  });

  it('returns true when currentPhotoIndex exceeds totalPhotos', () => {
    const state = makeState({ currentPhotoIndex: 12, totalPhotos: 10 });
    expect(isSessionComplete(state)).toBe(true);
  });

  it('returns false when there are still photos to review', () => {
    const state = makeState({ currentPhotoIndex: 5, totalPhotos: 10 });
    expect(isSessionComplete(state)).toBe(false);
  });

  it('returns false when totalPhotos is 0', () => {
    const state = makeState({ currentPhotoIndex: 0, totalPhotos: 0 });
    expect(isSessionComplete(state)).toBe(false);
  });

  it('returns false when sessionId is null', () => {
    const state = makeState({ currentPhotoIndex: 10, totalPhotos: 10, sessionId: null });
    expect(isSessionComplete(state)).toBe(false);
  });

  it('returns true for single-photo session completion', () => {
    const state = makeState({ currentPhotoIndex: 1, totalPhotos: 1, sessionId: 'sess-single' });
    expect(isSessionComplete(state)).toBe(true);
  });
});

describe('buildSummaryParams', () => {
  it('computes totalReviewed as keptCount + trashedCount', () => {
    const state = makeState({ keptCount: 7, trashedCount: 3 });
    const params = buildSummaryParams(state, 1700000000000);

    expect(params.totalReviewed).toBe(10);
    expect(params.keptCount).toBe(7);
    expect(params.trashedCount).toBe(3);
    expect(params.sessionStartTime).toBe(1700000000000);
  });

  it('handles all-kept session', () => {
    const state = makeState({ keptCount: 5, trashedCount: 0 });
    const params = buildSummaryParams(state, 1700000000000);

    expect(params.totalReviewed).toBe(5);
    expect(params.keptCount).toBe(5);
    expect(params.trashedCount).toBe(0);
  });

  it('handles all-trashed session', () => {
    const state = makeState({ keptCount: 0, trashedCount: 8 });
    const params = buildSummaryParams(state, 1700000000000);

    expect(params.totalReviewed).toBe(8);
    expect(params.keptCount).toBe(0);
    expect(params.trashedCount).toBe(8);
  });

  it('handles single-photo session', () => {
    const state = makeState({ keptCount: 1, trashedCount: 0 });
    const params = buildSummaryParams(state, 1700000000000);

    expect(params.totalReviewed).toBe(1);
  });

  it('preserves sessionStartTime exactly', () => {
    const startTime = 1609459200000;
    const state = makeState({ keptCount: 2, trashedCount: 3 });
    const params = buildSummaryParams(state, startTime);

    expect(params.sessionStartTime).toBe(startTime);
  });
});

describe('completeSession', () => {
  beforeEach(() => {
    mockMarkSessionComplete.mockClear();
  });

  it('calls markSessionComplete with the session ID', async () => {
    await completeSession('sess-42');
    expect(mockMarkSessionComplete).toHaveBeenCalledWith('sess-42');
  });

  it('does not throw when markSessionComplete rejects', async () => {
    mockMarkSessionComplete.mockRejectedValueOnce(new Error('DB error'));
    await expect(completeSession('sess-err')).resolves.toBeUndefined();
  });

  it('swallows errors silently (best-effort persistence)', async () => {
    mockMarkSessionComplete.mockRejectedValueOnce(new Error('disk full'));
    // Should resolve without error
    await completeSession('sess-fail');
    expect(mockMarkSessionComplete).toHaveBeenCalledWith('sess-fail');
  });
});
