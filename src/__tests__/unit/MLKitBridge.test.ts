import {
  parseLabels,
  parseFaceCount,
  withTimeout,
  detectLabels,
  detectFaces,
  analyzeImage,
  _internal,
  ML_TIMEOUT_MS,
} from '../../ml/MLKitBridge';

describe('MLKitBridge', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  describe('parseLabels', () => {
    it('extracts text property from label results', () => {
      const raw = [
        { text: 'Dog', confidence: 0.95 },
        { text: 'Outdoor', confidence: 0.88 },
        { text: 'Park', confidence: 0.72 },
      ];
      expect(parseLabels(raw)).toEqual(['Dog', 'Outdoor', 'Park']);
    });

    it('extracts label property when text is absent', () => {
      const raw = [
        { label: 'Cat', confidence: 0.9 },
        { label: 'Indoor', confidence: 0.8 },
      ];
      expect(parseLabels(raw)).toEqual(['Cat', 'Indoor']);
    });

    it('filters out empty strings', () => {
      const raw = [
        { text: 'Beach', confidence: 0.9 },
        { text: '', confidence: 0.1 },
        { text: 'Sunset', confidence: 0.7 },
      ];
      expect(parseLabels(raw)).toEqual(['Beach', 'Sunset']);
    });

    it('returns empty array for null input', () => {
      expect(parseLabels(null)).toEqual([]);
    });

    it('returns empty array for undefined input', () => {
      expect(parseLabels(undefined)).toEqual([]);
    });

    it('returns empty array for non-array input', () => {
      expect(parseLabels('not an array')).toEqual([]);
      expect(parseLabels(42)).toEqual([]);
      expect(parseLabels({})).toEqual([]);
    });

    it('returns empty array for empty array input', () => {
      expect(parseLabels([])).toEqual([]);
    });

    it('handles items with neither text nor label property', () => {
      const raw = [{ confidence: 0.9 }, { score: 0.8 }];
      expect(parseLabels(raw)).toEqual([]);
    });
  });

  describe('parseFaceCount', () => {
    it('returns length of array', () => {
      expect(parseFaceCount([{ bounds: {} }, { bounds: {} }, { bounds: {} }])).toBe(3);
    });

    it('returns 0 for empty array', () => {
      expect(parseFaceCount([])).toBe(0);
    });

    it('returns 0 for null', () => {
      expect(parseFaceCount(null)).toBe(0);
    });

    it('returns 0 for undefined', () => {
      expect(parseFaceCount(undefined)).toBe(0);
    });

    it('returns 0 for non-array', () => {
      expect(parseFaceCount('not array')).toBe(0);
      expect(parseFaceCount(42)).toBe(0);
      expect(parseFaceCount({})).toBe(0);
    });

    it('returns 1 for single face', () => {
      expect(parseFaceCount([{ bounds: {} }])).toBe(1);
    });
  });

  describe('withTimeout', () => {
    it('resolves with the promise result when it completes before timeout', async () => {
      const result = await withTimeout(Promise.resolve('done'), 5000, 'fallback');
      expect(result).toBe('done');
    });

    it('resolves with fallback when promise rejects', async () => {
      const result = await withTimeout(
        Promise.reject(new Error('fail')),
        5000,
        'fallback',
      );
      expect(result).toBe('fallback');
    });

    it('resolves with fallback on timeout', async () => {
      jest.useFakeTimers();
      const neverResolves = new Promise<string>(() => {});
      const promise = withTimeout(neverResolves, 5000, 'fallback');
      jest.advanceTimersByTime(5000);
      const result = await promise;
      expect(result).toBe('fallback');
    });

    it('resolves with result if promise completes just before timeout', async () => {
      jest.useFakeTimers();
      const delayed = new Promise<string>((resolve) => {
        setTimeout(() => resolve('just-in-time'), 4999);
      });
      const promise = withTimeout(delayed, 5000, 'fallback');
      jest.advanceTimersByTime(4999);
      const result = await promise;
      expect(result).toBe('just-in-time');
    });
  });

  describe('detectLabels', () => {
    it('returns empty array when ML Kit is not available', async () => {
      jest.spyOn(_internal, 'getImageLabeler').mockReturnValue(null);
      const result = await detectLabels('file:///photo.jpg');
      expect(result).toEqual([]);
    });

    it('returns detected labels when ML Kit is available', async () => {
      const mockLabeler = {
        label: jest.fn().mockResolvedValue([
          { text: 'Dog', confidence: 0.95 },
          { text: 'Outdoor', confidence: 0.88 },
        ]),
      };
      jest.spyOn(_internal, 'getImageLabeler').mockReturnValue(mockLabeler);

      const result = await detectLabels('file:///photo.jpg');
      expect(result).toEqual(['Dog', 'Outdoor']);
      expect(mockLabeler.label).toHaveBeenCalledWith('file:///photo.jpg');
    });

    it('returns empty array when label() throws', async () => {
      const mockLabeler = {
        label: jest.fn().mockRejectedValue(new Error('ML model failed')),
      };
      jest.spyOn(_internal, 'getImageLabeler').mockReturnValue(mockLabeler);

      const result = await detectLabels('file:///photo.jpg');
      expect(result).toEqual([]);
    });

    it('returns empty array on timeout', async () => {
      jest.useFakeTimers();
      const mockLabeler = {
        label: jest.fn().mockReturnValue(new Promise(() => {})),
      };
      jest.spyOn(_internal, 'getImageLabeler').mockReturnValue(mockLabeler);

      const promise = detectLabels('file:///photo.jpg');
      jest.advanceTimersByTime(ML_TIMEOUT_MS);
      const result = await promise;
      expect(result).toEqual([]);
    });
  });

  describe('detectFaces', () => {
    it('returns 0 when ML Kit is not available', async () => {
      jest.spyOn(_internal, 'getFaceDetector').mockReturnValue(null);
      const result = await detectFaces('file:///photo.jpg');
      expect(result).toBe(0);
    });

    it('returns face count when ML Kit is available', async () => {
      const mockDetector = {
        detect: jest.fn().mockResolvedValue([
          { bounds: {} },
          { bounds: {} },
          { bounds: {} },
        ]),
      };
      jest.spyOn(_internal, 'getFaceDetector').mockReturnValue(mockDetector);

      const result = await detectFaces('file:///photo.jpg');
      expect(result).toBe(3);
      expect(mockDetector.detect).toHaveBeenCalledWith('file:///photo.jpg');
    });

    it('returns 0 when detect() throws', async () => {
      const mockDetector = {
        detect: jest.fn().mockRejectedValue(new Error('Detection failed')),
      };
      jest.spyOn(_internal, 'getFaceDetector').mockReturnValue(mockDetector);

      const result = await detectFaces('file:///photo.jpg');
      expect(result).toBe(0);
    });

    it('returns 0 on timeout', async () => {
      jest.useFakeTimers();
      const mockDetector = {
        detect: jest.fn().mockReturnValue(new Promise(() => {})),
      };
      jest.spyOn(_internal, 'getFaceDetector').mockReturnValue(mockDetector);

      const promise = detectFaces('file:///photo.jpg');
      jest.advanceTimersByTime(ML_TIMEOUT_MS);
      const result = await promise;
      expect(result).toBe(0);
    });
  });

  describe('analyzeImage', () => {
    it('returns empty results when both modules are unavailable', async () => {
      jest.spyOn(_internal, 'getImageLabeler').mockReturnValue(null);
      jest.spyOn(_internal, 'getFaceDetector').mockReturnValue(null);

      const result = await analyzeImage('file:///photo.jpg');
      expect(result).toEqual({ labels: [], faceCount: 0 });
    });

    it('combines label and face detection results', async () => {
      const mockLabeler = {
        label: jest.fn().mockResolvedValue([
          { text: 'Person', confidence: 0.95 },
          { text: 'Beach', confidence: 0.88 },
        ]),
      };
      const mockDetector = {
        detect: jest.fn().mockResolvedValue([{ bounds: {} }, { bounds: {} }]),
      };
      jest.spyOn(_internal, 'getImageLabeler').mockReturnValue(mockLabeler);
      jest.spyOn(_internal, 'getFaceDetector').mockReturnValue(mockDetector);

      const result = await analyzeImage('file:///photo.jpg');
      expect(result).toEqual({ labels: ['Person', 'Beach'], faceCount: 2 });
    });

    it('returns partial results when only labels succeed', async () => {
      const mockLabeler = {
        label: jest.fn().mockResolvedValue([{ text: 'Food' }]),
      };
      const mockDetector = {
        detect: jest.fn().mockRejectedValue(new Error('Face detection failed')),
      };
      jest.spyOn(_internal, 'getImageLabeler').mockReturnValue(mockLabeler);
      jest.spyOn(_internal, 'getFaceDetector').mockReturnValue(mockDetector);

      const result = await analyzeImage('file:///photo.jpg');
      expect(result).toEqual({ labels: ['Food'], faceCount: 0 });
    });

    it('returns partial results when only face detection succeeds', async () => {
      const mockLabeler = {
        label: jest.fn().mockRejectedValue(new Error('Label detection failed')),
      };
      const mockDetector = {
        detect: jest.fn().mockResolvedValue([{ bounds: {} }]),
      };
      jest.spyOn(_internal, 'getImageLabeler').mockReturnValue(mockLabeler);
      jest.spyOn(_internal, 'getFaceDetector').mockReturnValue(mockDetector);

      const result = await analyzeImage('file:///photo.jpg');
      expect(result).toEqual({ labels: [], faceCount: 1 });
    });
  });
});
