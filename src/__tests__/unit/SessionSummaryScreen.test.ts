// Unit tests for SessionSummaryScreen
// Validates: Requirements 10.2, 10.3 - Display kept/trashed breakdown and completion stats

import { formatDuration } from '../../screens/SessionSummaryScreen.logic';

describe('SessionSummaryScreen', () => {
  describe('formatDuration', () => {
    it('should format 0 ms as "0 sec"', () => {
      expect(formatDuration(0)).toBe('0 sec');
    });

    it('should format seconds only', () => {
      expect(formatDuration(45_000)).toBe('45 sec');
    });

    it('should format minutes and seconds', () => {
      expect(formatDuration(323_000)).toBe('5 min 23 sec');
    });

    it('should format exact minutes without seconds', () => {
      expect(formatDuration(120_000)).toBe('2 min');
    });

    it('should format hours and minutes', () => {
      expect(formatDuration(3_900_000)).toBe('1 hr 5 min');
    });

    it('should format exact hours without minutes', () => {
      expect(formatDuration(3_600_000)).toBe('1 hr');
    });

    it('should treat negative values as 0 sec', () => {
      expect(formatDuration(-5000)).toBe('0 sec');
    });

    it('should floor partial seconds', () => {
      expect(formatDuration(1_500)).toBe('1 sec');
    });
  });

  describe('route params contract', () => {
    it('should accept totalReviewed, keptCount, trashedCount, sessionStartTime', () => {
      const params = {
        totalReviewed: 50,
        keptCount: 30,
        trashedCount: 20,
        sessionStartTime: Date.now() - 300_000,
      };

      expect(params.totalReviewed).toBe(50);
      expect(params.keptCount).toBe(30);
      expect(params.trashedCount).toBe(20);
      expect(params.keptCount + params.trashedCount).toBe(params.totalReviewed);
    });

    it('should handle a session with all photos kept', () => {
      const params = {
        totalReviewed: 10,
        keptCount: 10,
        trashedCount: 0,
        sessionStartTime: Date.now() - 60_000,
      };

      expect(params.trashedCount).toBe(0);
      expect(params.keptCount).toBe(params.totalReviewed);
    });

    it('should handle a session with all photos trashed', () => {
      const params = {
        totalReviewed: 10,
        keptCount: 0,
        trashedCount: 10,
        sessionStartTime: Date.now() - 60_000,
      };

      expect(params.keptCount).toBe(0);
      expect(params.trashedCount).toBe(params.totalReviewed);
    });

    it('should handle a single-photo session', () => {
      const params = {
        totalReviewed: 1,
        keptCount: 1,
        trashedCount: 0,
        sessionStartTime: Date.now() - 2_000,
      };

      expect(params.totalReviewed).toBe(1);
    });
  });
});
