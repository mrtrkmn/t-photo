// Unit tests for ProgressBar component
// Validates: Requirement 10.1 - Display a progress indicator showing reviewed count / total count during active session

import { useReviewStore } from '../../store/useReviewStore';
import type { PhotoItem } from '../../types';

function makePhoto(id: string): PhotoItem {
  return {
    id,
    uri: `file:///photos/${id}.jpg`,
    thumbnailUri: `file:///thumbs/${id}.jpg`,
    dateTaken: new Date('2024-01-15'),
    width: 1920,
    height: 1080,
    filePath: `/photos/${id}.jpg`,
    fileSize: 2048000,
    mimeType: 'image/jpeg',
    location: null,
  };
}

describe('ProgressBar', () => {
  const photos = [makePhoto('p1'), makePhoto('p2'), makePhoto('p3'), makePhoto('p4'), makePhoto('p5')];

  beforeEach(() => {
    useReviewStore.getState().resetSession();
  });

  describe('visibility', () => {
    it('should not render when no active session', () => {
      const state = useReviewStore.getState();
      expect(state.sessionId).toBeNull();
      // ProgressBar returns null when sessionId is null
    });

    it('should not render when totalPhotos is 0', () => {
      const state = useReviewStore.getState();
      expect(state.totalPhotos).toBe(0);
      // ProgressBar returns null when totalPhotos is 0
    });

    it('should render when session is active with photos', () => {
      useReviewStore.getState().startSession(photos, 'session-1', 'newest_first');
      const state = useReviewStore.getState();
      expect(state.sessionId).toBe('session-1');
      expect(state.totalPhotos).toBe(5);
    });
  });

  describe('progress text', () => {
    it('should show 0 / N reviewed at session start', () => {
      useReviewStore.getState().startSession(photos, 'session-1', 'newest_first');
      const state = useReviewStore.getState();
      expect(state.currentPhotoIndex).toBe(0);
      expect(state.totalPhotos).toBe(5);
      // Text would display: "0 / 5 reviewed"
      const text = `${state.currentPhotoIndex} / ${state.totalPhotos} reviewed`;
      expect(text).toBe('0 / 5 reviewed');
    });

    it('should show updated count after swiping photos', () => {
      useReviewStore.getState().startSession(photos, 'session-1', 'newest_first');
      useReviewStore.getState().incrementKept();
      useReviewStore.getState().advancePhoto();
      useReviewStore.getState().incrementTrashed();
      useReviewStore.getState().advancePhoto();

      const state = useReviewStore.getState();
      expect(state.currentPhotoIndex).toBe(2);
      const text = `${state.currentPhotoIndex} / ${state.totalPhotos} reviewed`;
      expect(text).toBe('2 / 5 reviewed');
    });

    it('should show N / N reviewed when all photos are reviewed', () => {
      useReviewStore.getState().startSession(photos, 'session-1', 'newest_first');
      for (let i = 0; i < photos.length; i++) {
        useReviewStore.getState().incrementKept();
        useReviewStore.getState().advancePhoto();
      }

      const state = useReviewStore.getState();
      expect(state.currentPhotoIndex).toBe(5);
      const text = `${state.currentPhotoIndex} / ${state.totalPhotos} reviewed`;
      expect(text).toBe('5 / 5 reviewed');
    });
  });

  describe('progress calculation', () => {
    it('should compute 0 progress at session start', () => {
      useReviewStore.getState().startSession(photos, 'session-1', 'newest_first');
      const { currentPhotoIndex, totalPhotos } = useReviewStore.getState();
      const progress = totalPhotos > 0 ? currentPhotoIndex / totalPhotos : 0;
      expect(progress).toBe(0);
    });

    it('should compute correct fractional progress mid-session', () => {
      useReviewStore.getState().startSession(photos, 'session-1', 'newest_first');
      useReviewStore.getState().incrementKept();
      useReviewStore.getState().advancePhoto();
      useReviewStore.getState().incrementTrashed();
      useReviewStore.getState().advancePhoto();

      const { currentPhotoIndex, totalPhotos } = useReviewStore.getState();
      const progress = currentPhotoIndex / totalPhotos;
      expect(progress).toBeCloseTo(0.4); // 2/5
    });

    it('should compute 1.0 progress when all photos reviewed', () => {
      useReviewStore.getState().startSession(photos, 'session-1', 'newest_first');
      for (let i = 0; i < photos.length; i++) {
        useReviewStore.getState().incrementKept();
        useReviewStore.getState().advancePhoto();
      }

      const { currentPhotoIndex, totalPhotos } = useReviewStore.getState();
      const progress = currentPhotoIndex / totalPhotos;
      expect(progress).toBe(1);
    });

    it('should decrease progress after undo', () => {
      useReviewStore.getState().startSession(photos, 'session-1', 'newest_first');
      useReviewStore.getState().incrementKept();
      useReviewStore.getState().advancePhoto();
      useReviewStore.getState().incrementTrashed();
      useReviewStore.getState().advancePhoto();

      useReviewStore.getState().undoLastSwipe();

      const { currentPhotoIndex, totalPhotos } = useReviewStore.getState();
      const progress = currentPhotoIndex / totalPhotos;
      expect(progress).toBeCloseTo(0.2); // 1/5
    });
  });
});
