import {
  buildSummary,
  formatDate,
  getTimeOfDay,
  describeFaces,
  truncateToMaxWords,
  SummaryInput,
} from '../../ml/SummaryBuilder';

describe('SummaryBuilder', () => {
  const baseInput: SummaryInput = {
    photoId: 'photo-1',
    labels: [],
    faceCount: 0,
    dateTaken: null,
    location: null,
  };

  describe('formatDate', () => {
    it('formats a date correctly', () => {
      const date = new Date(2024, 2, 5); // March 5, 2024
      expect(formatDate(date)).toBe('Mar 5, 2024');
    });

    it('formats January 1', () => {
      const date = new Date(2023, 0, 1);
      expect(formatDate(date)).toBe('Jan 1, 2023');
    });
  });

  describe('getTimeOfDay', () => {
    it('returns morning for 8am', () => {
      const date = new Date(2024, 0, 1, 8);
      expect(getTimeOfDay(date)).toBe('morning');
    });

    it('returns afternoon for 1pm', () => {
      const date = new Date(2024, 0, 1, 13);
      expect(getTimeOfDay(date)).toBe('afternoon');
    });

    it('returns evening for 7pm', () => {
      const date = new Date(2024, 0, 1, 19);
      expect(getTimeOfDay(date)).toBe('evening');
    });

    it('returns night for 11pm', () => {
      const date = new Date(2024, 0, 1, 23);
      expect(getTimeOfDay(date)).toBe('night');
    });

    it('returns night for 3am', () => {
      const date = new Date(2024, 0, 1, 3);
      expect(getTimeOfDay(date)).toBe('night');
    });
  });

  describe('describeFaces', () => {
    it('returns empty string for 0 faces', () => {
      expect(describeFaces(0)).toBe('');
    });

    it('returns "1 person" for 1 face', () => {
      expect(describeFaces(1)).toBe('1 person');
    });

    it('returns "3 people" for 3 faces', () => {
      expect(describeFaces(3)).toBe('3 people');
    });
  });

  describe('truncateToMaxWords', () => {
    it('returns text unchanged if ≤15 words', () => {
      const text = 'one two three';
      expect(truncateToMaxWords(text)).toBe('one two three');
    });

    it('truncates text to 15 words', () => {
      const words = Array.from({ length: 20 }, (_, i) => `word${i}`);
      const result = truncateToMaxWords(words.join(' '));
      expect(result.split(/\s+/).length).toBe(15);
    });
  });

  describe('buildSummary', () => {
    it('returns fallback when no data is available', () => {
      const result = buildSummary(baseInput);
      expect(result.summary).toBe('Photo from your library');
      expect(result.source).toBe('metadata_only');
      expect(result.photoId).toBe('photo-1');
    });

    it('includes labels in summary with source ml', () => {
      const result = buildSummary({
        ...baseInput,
        labels: ['beach', 'sunset', 'ocean'],
      });
      expect(result.summary).toContain('beach');
      expect(result.source).toBe('ml');
    });

    it('includes face count in summary', () => {
      const result = buildSummary({
        ...baseInput,
        faceCount: 2,
      });
      expect(result.summary).toContain('2 people');
      expect(result.source).toBe('ml');
    });

    it('combines faces and labels', () => {
      const result = buildSummary({
        ...baseInput,
        labels: ['beach'],
        faceCount: 2,
      });
      expect(result.summary).toContain('2 people');
      expect(result.summary).toContain('beach');
    });

    it('includes time of day from dateTaken', () => {
      const result = buildSummary({
        ...baseInput,
        labels: ['park'],
        dateTaken: new Date(2024, 5, 15, 19, 0), // 7pm = evening
      });
      expect(result.summary).toContain('evening');
    });

    it('uses metadata_only source when only date is available', () => {
      const result = buildSummary({
        ...baseInput,
        dateTaken: new Date(2024, 5, 15, 10, 0),
      });
      expect(result.source).toBe('metadata_only');
      expect(result.summary).toContain('morning');
      expect(result.summary).toContain('Jun 15, 2024');
      expect(result.summary).toMatch(/^Photo taken/);
    });

    it('generates metadata-only summary with location when ML returns nothing', () => {
      const result = buildSummary({
        ...baseInput,
        location: { latitude: 34.0, longitude: -118.0 },
      });
      expect(result.source).toBe('metadata_only');
      expect(result.summary).toContain('outdoors');
      expect(result.summary).toMatch(/^Photo taken/);
    });

    it('generates metadata-only summary with date and location', () => {
      const result = buildSummary({
        ...baseInput,
        dateTaken: new Date(2024, 2, 5, 9, 0), // March 5, 2024, morning
        location: { latitude: 34.0, longitude: -118.0 },
      });
      expect(result.source).toBe('metadata_only');
      expect(result.summary).toBe('Photo taken outdoors in the morning on Mar 5, 2024');
    });

    it('generates metadata-only summary with date only (no location)', () => {
      const result = buildSummary({
        ...baseInput,
        dateTaken: new Date(2023, 0, 1, 8, 0), // Jan 1, 2023, morning
      });
      expect(result.source).toBe('metadata_only');
      expect(result.summary).toBe('Photo taken in the morning on Jan 1, 2023');
    });

    it('always produces summary ≤15 words', () => {
      const result = buildSummary({
        ...baseInput,
        labels: ['beach', 'sunset', 'ocean', 'waves', 'sand', 'sky'],
        faceCount: 5,
        dateTaken: new Date(2024, 5, 15, 19, 0),
        location: { latitude: 34.0, longitude: -118.0 },
      });
      const wordCount = result.summary.split(/\s+/).filter(Boolean).length;
      expect(wordCount).toBeLessThanOrEqual(15);
    });

    it('preserves photoId in result', () => {
      const result = buildSummary({
        ...baseInput,
        photoId: 'test-photo-42',
      });
      expect(result.photoId).toBe('test-photo-42');
    });

    it('preserves labels array in result', () => {
      const labels = ['dog', 'park'];
      const result = buildSummary({ ...baseInput, labels });
      expect(result.labels).toEqual(labels);
    });

    it('preserves faceCount in result', () => {
      const result = buildSummary({ ...baseInput, faceCount: 3 });
      expect(result.faceCount).toBe(3);
    });

    it('sets generatedAt to a Date', () => {
      const result = buildSummary(baseInput);
      expect(result.generatedAt).toBeInstanceOf(Date);
    });

    it('handles single person with labels', () => {
      const result = buildSummary({
        ...baseInput,
        labels: ['garden'],
        faceCount: 1,
      });
      expect(result.summary).toContain('1 person');
      expect(result.summary).toContain('garden');
    });
  });
});
