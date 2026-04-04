// Photo Swipe Reviewer - Type Definitions

export interface PhotoItem {
  id: string;
  uri: string;
  thumbnailUri: string;
  dateTaken: Date | null;
  width: number;
  height: number;
  filePath: string;
  fileSize: number;
  mimeType: string;
  location: { latitude: number; longitude: number } | null;
}

export type SwipeAction = 'kept' | 'trashed';

export interface SwipeRecord {
  id: string;
  photoId: string;
  action: SwipeAction;
  timestamp: Date;
  sessionId: string;
}

export interface SummaryResult {
  photoId: string;
  summary: string;
  labels: string[];
  faceCount: number;
  source: 'ml' | 'metadata_only';
  generatedAt: Date;
}

export interface ReviewSession {
  id: string;
  startedAt: Date;
  completedAt: Date | null;
  currentPhotoIndex: number;
  totalPhotos: number;
  keptCount: number;
  trashedCount: number;
  sortOrder: SortOrder;
}

export interface TrashedPhoto {
  photoId: string;
  trashedAt: Date;
  expiresAt: Date;
  daysRemaining: number;
}

export interface Settings {
  trashRetentionDays: 7 | 14 | 30;
  sortOrder: SortOrder;
  summaryDisplayDurationSeconds: 2 | 3 | 5;
  onboardingCompleted: boolean;
  privacyNoticeAccepted: boolean;
}

export type SortOrder = 'newest_first' | 'oldest_first';

export type PermissionStatus = 'granted' | 'denied' | 'blocked' | 'limited';

export interface DeleteResult {
  succeeded: string[];
  failed: { photoId: string; error: string }[];
}
