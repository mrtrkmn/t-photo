// Photo Swipe Reviewer - ML Kit Bridge
// Integrates Google ML Kit for on-device label detection and face detection.

/** Result from ML Kit label detection */
export interface MLLabelResult {
  labels: string[];
}

/** Result from ML Kit face detection */
export interface MLFaceResult {
  faceCount: number;
}

/** Combined analysis result */
export interface MLAnalysisResult {
  labels: string[];
  faceCount: number;
}

/** Timeout duration for each ML analysis call (ms) */
export const ML_TIMEOUT_MS = 5000;

/**
 * Creates a promise that resolves with fallback after the given timeout,
 * or resolves with the original result if it completes first.
 * Errors in the original promise also resolve to the fallback.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise
      .then((result) => {
        clearTimeout(timer);
        resolve(result);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(fallback);
      });
  });
}

/**
 * Parse raw ML Kit label results into an array of label strings.
 */
export function parseLabels(rawResult: unknown): string[] {
  if (!Array.isArray(rawResult)) return [];
  return rawResult
    .map((item: any) => String(item.text ?? item.label ?? ''))
    .filter(Boolean);
}

/**
 * Parse raw ML Kit face detection results into a face count.
 */
export function parseFaceCount(rawResult: unknown): number {
  if (!Array.isArray(rawResult)) return 0;
  return rawResult.length;
}

/**
 * Internal module loaders — exposed via `_internal` for testability.
 * In production, these dynamically require the native ML Kit modules.
 */
export const _internal = {
  getImageLabeler(): any | null {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const mod = require('@react-native-ml-kit/image-labeling');
      return mod?.default ?? mod;
    } catch {
      return null;
    }
  },

  getFaceDetector(): any | null {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const mod = require('@react-native-ml-kit/face-detection');
      return mod?.default ?? mod;
    } catch {
      return null;
    }
  },
};

/**
 * Detect labels in an image using Google ML Kit.
 * Returns an array of detected label strings.
 * Gracefully returns empty array if ML Kit is unavailable or analysis fails/times out.
 */
export async function detectLabels(imageUri: string): Promise<string[]> {
  const labeler = _internal.getImageLabeler();
  if (!labeler) {
    return [];
  }

  const labelPromise = labeler.label(imageUri).then(parseLabels);
  return withTimeout(labelPromise, ML_TIMEOUT_MS, []);
}

/**
 * Detect faces in an image using Google ML Kit.
 * Returns the count of detected faces.
 * Gracefully returns 0 if ML Kit is unavailable or analysis fails/times out.
 */
export async function detectFaces(imageUri: string): Promise<number> {
  const detector = _internal.getFaceDetector();
  if (!detector) {
    return 0;
  }

  const facePromise = detector.detect(imageUri).then(parseFaceCount);
  return withTimeout(facePromise, ML_TIMEOUT_MS, 0);
}

/**
 * Analyze an image for both labels and faces.
 * Runs both detections in parallel with individual timeouts.
 * Returns combined result with labels array and face count.
 */
export async function analyzeImage(imageUri: string): Promise<MLAnalysisResult> {
  const [labels, faceCount] = await Promise.all([
    detectLabels(imageUri),
    detectFaces(imageUri),
  ]);
  return { labels, faceCount };
}
