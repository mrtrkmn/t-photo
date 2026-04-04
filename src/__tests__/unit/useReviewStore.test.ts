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
    fileSize: 2_000_000,
    mimeType: 'image/jpeg',
    location: null,
  };
}

describe('useReviewStore', () => {
  beforeEach(() => {
    useReviewStore.getState().resetSession();
  });

  describe('initial state', () => {
    it('should have zeroed counters and empty queue', () => {
      const s = useReviewStore.getState();
      expect(s.currentPhotoIndex).toBe(0);
      expect(s.keptCount).toBe(0);
      expect(s.trashedCount).toBe(0);
      expect(s.totalPhotos).toBe(0);
      expect(s.photoQueue).toEqual([]);
      expect(s.sessionId).toBeNull();
      expect(s.sortOrder).toBe('newest_first');
      expect(s.lastSwipeAction).toBeNull();
    });
  });

  describe('startSession', () => {
    it('should initialise session with provided photos and metadata', () => {
      const photos = [makePhoto('a'), makePhoto('b'), makePhoto('c')];
      useReviewStore.getState().startSession(photos, 'sess-1', 'oldest_first');

      const s = useReviewStore.getState();
      expect(s.photoQueue).toEqual(photos);
      expect(s.sessionId).toBe('sess-1');
      expect(s.sortOrder).toBe('oldest_first');
      expect(s.totalPhotos).toBe(3);
      expect(s.currentPhotoIndex).toBe(0);
      expect(s.keptCount).toBe(0);
      expect(s.trashedCount).toBe(0);
    });

    it('should reset counters when starting a new session over an existing one', () => {
      const store = useReviewStore.getState();
      store.startSession([makePhoto('a')], 'sess-1', 'newest_first');
      store.incrementKept();
      store.advancePhoto();

      // Start a fresh session
      useReviewStore.getState().startSession([makePhoto('x'), makePhoto('y')], 'sess-2', 'oldest_first');

      const s = useReviewStore.getState();
      expect(s.sessionId).toBe('sess-2');
      expect(s.currentPhotoIndex).toBe(0);
      expect(s.keptCount).toBe(0);
      expect(s.totalPhotos).toBe(2);
    });
  });

  describe('advancePhoto', () => {
    it('should increment currentPhotoIndex by 1', () => {
      useReviewStore.getState().startSession([makePhoto('a'), makePhoto('b')], 's', 'newest_first');
      useReviewStore.getState().advancePhoto();
      expect(useReviewStore.getState().currentPhotoIndex).toBe(1);
    });
  });

  describe('incrementKept', () => {
    it('should increment keptCount and set lastSwipeAction to kept', () => {
      useReviewStore.getState().incrementKept();
      const s = useReviewStore.getState();
      expect(s.keptCount).toBe(1);
      expect(s.lastSwipeAction).toBe('kept');
    });
  });

  describe('incrementTrashed', () => {
    it('should increment trashedCount and set lastSwipeAction to trashed', () => {
      useReviewStore.getState().incrementTrashed();
      const s = useReviewStore.getState();
      expect(s.trashedCount).toBe(1);
      expect(s.lastSwipeAction).toBe('trashed');
    });
  });

  describe('undoLastSwipe', () => {
    it('should decrement index and keptCount when last action was kept', () => {
      const store = useReviewStore.getState();
      store.startSession([makePhoto('a'), makePhoto('b')], 's', 'newest_first');
      store.incrementKept();
      store.advancePhoto();

      useReviewStore.getState().undoLastSwipe();

      const s = useReviewStore.getState();
      expect(s.currentPhotoIndex).toBe(0);
      expect(s.keptCount).toBe(0);
      expect(s.lastSwipeAction).toBeNull();
    });

    it('should decrement index and trashedCount when last action was trashed', () => {
      const store = useReviewStore.getState();
      store.startSession([makePhoto('a'), makePhoto('b')], 's', 'newest_first');
      store.incrementTrashed();
      store.advancePhoto();

      useReviewStore.getState().undoLastSwipe();

      const s = useReviewStore.getState();
      expect(s.currentPhotoIndex).toBe(0);
      expect(s.trashedCount).toBe(0);
      expect(s.lastSwipeAction).toBeNull();
    });

    it('should be a no-op when there is no last swipe action', () => {
      useReviewStore.getState().startSession([makePhoto('a')], 's', 'newest_first');
      useReviewStore.getState().undoLastSwipe();

      expect(useReviewStore.getState().currentPhotoIndex).toBe(0);
    });

    it('should be a no-op when currentPhotoIndex is 0', () => {
      const store = useReviewStore.getState();
      store.startSession([makePhoto('a')], 's', 'newest_first');
      // Force lastSwipeAction without advancing (edge case)
      store.incrementKept();
      // index is still 0 because we didn't call advancePhoto
      useReviewStore.getState().undoLastSwipe();

      // Should not go negative
      expect(useReviewStore.getState().currentPhotoIndex).toBe(0);
    });

    it('should only allow one undo (lastSwipeAction cleared after undo)', () => {
      const store = useReviewStore.getState();
      store.startSession([makePhoto('a'), makePhoto('b'), makePhoto('c')], 's', 'newest_first');
      store.incrementKept();
      store.advancePhoto();
      store.incrementTrashed();
      store.advancePhoto();

      // First undo reverses the trashed action
      useReviewStore.getState().undoLastSwipe();
      expect(useReviewStore.getState().currentPhotoIndex).toBe(1);
      expect(useReviewStore.getState().trashedCount).toBe(0);

      // Second undo should be a no-op (lastSwipeAction is null)
      useReviewStore.getState().undoLastSwipe();
      expect(useReviewStore.getState().currentPhotoIndex).toBe(1);
    });
  });

  describe('appendPhotos', () => {
    it('should add photos to the end of the queue and update totalPhotos', () => {
      const store = useReviewStore.getState();
      store.startSession([makePhoto('a')], 's', 'newest_first');

      useReviewStore.getState().appendPhotos([makePhoto('b'), makePhoto('c')]);

      const s = useReviewStore.getState();
      expect(s.photoQueue).toHaveLength(3);
      expect(s.totalPhotos).toBe(3);
      expect(s.photoQueue[2].id).toBe('c');
    });

    it('should work on an empty queue', () => {
      useReviewStore.getState().appendPhotos([makePhoto('x')]);
      const s = useReviewStore.getState();
      expect(s.photoQueue).toHaveLength(1);
      expect(s.totalPhotos).toBe(1);
    });
  });

  describe('resetSession', () => {
    it('should restore all state to initial values', () => {
      const store = useReviewStore.getState();
      store.startSession([makePhoto('a'), makePhoto('b')], 'sess-1', 'oldest_first');
      store.incrementKept();
      store.advancePhoto();

      useReviewStore.getState().resetSession();

      const s = useReviewStore.getState();
      expect(s.currentPhotoIndex).toBe(0);
      expect(s.keptCount).toBe(0);
      expect(s.trashedCount).toBe(0);
      expect(s.totalPhotos).toBe(0);
      expect(s.photoQueue).toEqual([]);
      expect(s.sessionId).toBeNull();
      expect(s.sortOrder).toBe('newest_first');
      expect(s.lastSwipeAction).toBeNull();
    });
  });

  describe('restoreSession', () => {
    it('should restore session from persisted state', () => {
      const photos = [makePhoto('a'), makePhoto('b'), makePhoto('c')];
      useReviewStore.getState().restoreSession({
        currentPhotoIndex: 1,
        keptCount: 1,
        trashedCount: 0,
        totalPhotos: 3,
        photoQueue: photos,
        sessionId: 'restored-sess',
        sortOrder: 'oldest_first',
      });

      const s = useReviewStore.getState();
      expect(s.currentPhotoIndex).toBe(1);
      expect(s.keptCount).toBe(1);
      expect(s.trashedCount).toBe(0);
      expect(s.totalPhotos).toBe(3);
      expect(s.photoQueue).toEqual(photos);
      expect(s.sessionId).toBe('restored-sess');
      expect(s.sortOrder).toBe('oldest_first');
      expect(s.lastSwipeAction).toBeNull();
    });
  });
});
