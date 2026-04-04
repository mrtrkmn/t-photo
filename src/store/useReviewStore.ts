// Photo Swipe Reviewer - Zustand Review Store
import { create } from 'zustand';
import type { PhotoItem, SortOrder, SwipeAction } from '../types';

export interface ReviewStoreState {
  currentPhotoIndex: number;
  keptCount: number;
  trashedCount: number;
  totalPhotos: number;
  photoQueue: PhotoItem[];
  sessionId: string | null;
  sortOrder: SortOrder;
  /** Tracks the action type of the last swipe for undo support. */
  lastSwipeAction: SwipeAction | null;
}

export interface ReviewStoreActions {
  startSession(photos: PhotoItem[], sessionId: string, sortOrder: SortOrder): void;
  advancePhoto(): void;
  incrementKept(): void;
  incrementTrashed(): void;
  undoLastSwipe(): void;
  appendPhotos(photos: PhotoItem[]): void;
  resetSession(): void;
  restoreSession(session: {
    currentPhotoIndex: number;
    keptCount: number;
    trashedCount: number;
    totalPhotos: number;
    photoQueue: PhotoItem[];
    sessionId: string;
    sortOrder: SortOrder;
  }): void;
}

export type ReviewStore = ReviewStoreState & ReviewStoreActions;

const initialState: ReviewStoreState = {
  currentPhotoIndex: 0,
  keptCount: 0,
  trashedCount: 0,
  totalPhotos: 0,
  photoQueue: [],
  sessionId: null,
  sortOrder: 'newest_first',
  lastSwipeAction: null,
};

export const useReviewStore = create<ReviewStore>((set) => ({
  ...initialState,

  startSession(photos, sessionId, sortOrder) {
    set({
      photoQueue: photos,
      sessionId,
      sortOrder,
      totalPhotos: photos.length,
      currentPhotoIndex: 0,
      keptCount: 0,
      trashedCount: 0,
      lastSwipeAction: null,
    });
  },

  advancePhoto() {
    set((state) => ({
      currentPhotoIndex: state.currentPhotoIndex + 1,
    }));
  },

  incrementKept() {
    set((state) => ({
      keptCount: state.keptCount + 1,
      lastSwipeAction: 'kept',
    }));
  },

  incrementTrashed() {
    set((state) => ({
      trashedCount: state.trashedCount + 1,
      lastSwipeAction: 'trashed',
    }));
  },

  undoLastSwipe() {
    set((state) => {
      if (state.currentPhotoIndex <= 0 || state.lastSwipeAction === null) {
        return state;
      }
      const updates: Partial<ReviewStoreState> = {
        currentPhotoIndex: state.currentPhotoIndex - 1,
        lastSwipeAction: null,
      };
      if (state.lastSwipeAction === 'kept') {
        updates.keptCount = state.keptCount - 1;
      } else {
        updates.trashedCount = state.trashedCount - 1;
      }
      return updates;
    });
  },

  appendPhotos(photos) {
    set((state) => ({
      photoQueue: [...state.photoQueue, ...photos],
      totalPhotos: state.totalPhotos + photos.length,
    }));
  },

  resetSession() {
    set(initialState);
  },

  restoreSession(session) {
    set({
      currentPhotoIndex: session.currentPhotoIndex,
      keptCount: session.keptCount,
      trashedCount: session.trashedCount,
      totalPhotos: session.totalPhotos,
      photoQueue: session.photoQueue,
      sessionId: session.sessionId,
      sortOrder: session.sortOrder,
      lastSwipeAction: null,
    });
  },
}));
