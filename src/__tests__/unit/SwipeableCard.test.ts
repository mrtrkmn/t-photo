import {
  calculateRotation,
  calculateSwipeProgress,
  isSwipeComplete,
  getSwipeDirection,
  getSwipeThreshold,
  MAX_ROTATION_DEG,
  SWIPE_THRESHOLD_RATIO,
} from '../../components/SwipeableCard.logic';

/** Use a realistic screen width for tests */
const SCREEN_WIDTH = 400;
const THRESHOLD = SCREEN_WIDTH * SWIPE_THRESHOLD_RATIO; // 120

describe('SwipeableCard.logic', () => {
  describe('getSwipeThreshold', () => {
    it('returns 30% of screen width', () => {
      expect(getSwipeThreshold(400)).toBe(120);
    });

    it('returns 0 for 0 screen width', () => {
      expect(getSwipeThreshold(0)).toBe(0);
    });
  });

  describe('calculateRotation', () => {
    it('returns 0 when translateX is 0', () => {
      expect(calculateRotation(0, SCREEN_WIDTH)).toBe(0);
    });

    it('returns positive rotation for positive translateX', () => {
      expect(calculateRotation(100, SCREEN_WIDTH)).toBeGreaterThan(0);
    });

    it('returns negative rotation for negative translateX', () => {
      expect(calculateRotation(-100, SCREEN_WIDTH)).toBeLessThan(0);
    });

    it('clamps rotation to MAX_ROTATION_DEG', () => {
      expect(calculateRotation(99999, SCREEN_WIDTH)).toBe(MAX_ROTATION_DEG);
    });

    it('clamps rotation to -MAX_ROTATION_DEG', () => {
      expect(calculateRotation(-99999, SCREEN_WIDTH)).toBe(-MAX_ROTATION_DEG);
    });

    it('produces symmetric rotation for equal positive and negative displacement', () => {
      const pos = calculateRotation(50, SCREEN_WIDTH);
      const neg = calculateRotation(-50, SCREEN_WIDTH);
      expect(pos).toBe(-neg);
    });

    it('returns 0 when screenWidth is 0', () => {
      expect(calculateRotation(100, 0)).toBe(0);
    });
  });

  describe('calculateSwipeProgress', () => {
    it('returns 0 when translateX is 0', () => {
      expect(calculateSwipeProgress(0, SCREEN_WIDTH)).toBe(0);
    });

    it('returns 1 when translateX equals threshold', () => {
      expect(calculateSwipeProgress(THRESHOLD, SCREEN_WIDTH)).toBe(1);
    });

    it('returns 1 when translateX exceeds threshold', () => {
      expect(calculateSwipeProgress(THRESHOLD * 2, SCREEN_WIDTH)).toBe(1);
    });

    it('returns 0.5 at half the threshold', () => {
      expect(calculateSwipeProgress(THRESHOLD * 0.5, SCREEN_WIDTH)).toBeCloseTo(0.5);
    });

    it('works with negative translateX (uses absolute value)', () => {
      expect(calculateSwipeProgress(-THRESHOLD, SCREEN_WIDTH)).toBe(1);
    });

    it('returns 0 when screenWidth is 0', () => {
      expect(calculateSwipeProgress(100, 0)).toBe(0);
    });
  });

  describe('isSwipeComplete', () => {
    it('returns false when translateX is 0', () => {
      expect(isSwipeComplete(0, SCREEN_WIDTH)).toBe(false);
    });

    it('returns true when translateX equals threshold', () => {
      expect(isSwipeComplete(THRESHOLD, SCREEN_WIDTH)).toBe(true);
    });

    it('returns true when translateX exceeds threshold', () => {
      expect(isSwipeComplete(THRESHOLD + 1, SCREEN_WIDTH)).toBe(true);
    });

    it('returns false when translateX is below threshold', () => {
      expect(isSwipeComplete(THRESHOLD - 1, SCREEN_WIDTH)).toBe(false);
    });

    it('returns true for negative translateX beyond threshold', () => {
      expect(isSwipeComplete(-THRESHOLD, SCREEN_WIDTH)).toBe(true);
    });
  });

  describe('getSwipeDirection', () => {
    it('returns "none" when translateX is 0', () => {
      expect(getSwipeDirection(0)).toBe('none');
    });

    it('returns "right" for positive translateX', () => {
      expect(getSwipeDirection(100)).toBe('right');
    });

    it('returns "left" for negative translateX', () => {
      expect(getSwipeDirection(-100)).toBe('left');
    });
  });
});
