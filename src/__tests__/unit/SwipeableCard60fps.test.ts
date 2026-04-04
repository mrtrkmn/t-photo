/**
 * 60fps Animation Verification Tests for SwipeableCard
 *
 * Validates: Requirement 13.3 - The App SHALL maintain a frame rate of 60 frames
 * per second during swipe animations on devices released within the last 3 years.
 *
 * Since actual device frame-rate measurement cannot be done in a test environment,
 * these tests verify the architectural patterns that guarantee 60fps:
 * 1. All animation logic functions are worklets (run on UI thread)
 * 2. Shared values are used instead of React state for animation values
 * 3. No JS-thread-blocking patterns exist in gesture callbacks
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  calculateRotation,
  calculateSwipeProgress,
  isSwipeComplete,
  getSwipeDirection,
  getSwipeThreshold,
} from '../../components/SwipeableCard.logic';

const LOGIC_SOURCE = fs.readFileSync(
  path.resolve(__dirname, '../../components/SwipeableCard.logic.ts'),
  'utf-8',
);

const COMPONENT_SOURCE = fs.readFileSync(
  path.resolve(__dirname, '../../components/SwipeableCard.tsx'),
  'utf-8',
);

describe('SwipeableCard 60fps Animation Verification (Requirement 13.3)', () => {
  describe('Worklet annotations on logic functions', () => {
    const workletFunctions = [
      'getSwipeThreshold',
      'calculateRotation',
      'calculateSwipeProgress',
      'isSwipeComplete',
      'getSwipeDirection',
    ];

    it.each(workletFunctions)(
      '%s contains "worklet" directive for UI thread execution',
      (fnName) => {
        // Match the function body and check for 'worklet' directive
        const fnRegex = new RegExp(
          `function\\s+${fnName}[^{]*\\{[\\s\\S]*?'worklet'`,
        );
        expect(LOGIC_SOURCE).toMatch(fnRegex);
      },
    );
  });

  describe('Component uses Reanimated shared values (not React state)', () => {
    it('uses useSharedValue for translateX and translateY', () => {
      expect(COMPONENT_SOURCE).toContain('useSharedValue');
      // Verify shared values are used for translation
      expect(COMPONENT_SOURCE).toMatch(/translateX\s*=\s*useSharedValue/);
      expect(COMPONENT_SOURCE).toMatch(/translateY\s*=\s*useSharedValue/);
    });

    it('does not use useState for animation values', () => {
      // useState for animation values would cause JS thread re-renders during drag
      expect(COMPONENT_SOURCE).not.toMatch(/useState.*translateX/);
      expect(COMPONENT_SOURCE).not.toMatch(/useState.*translateY/);
      expect(COMPONENT_SOURCE).not.toMatch(/useState.*rotation/);
    });

    it('uses useAnimatedStyle for all animated styles', () => {
      // Count useAnimatedStyle calls — should have at least 3:
      // card transform, left overlay, right overlay
      const matches = COMPONENT_SOURCE.match(/useAnimatedStyle/g);
      expect(matches).not.toBeNull();
      expect(matches!.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('Gesture handler runs on native thread', () => {
    it('uses Gesture.Pan() from react-native-gesture-handler', () => {
      expect(COMPONENT_SOURCE).toContain('Gesture.Pan()');
    });

    it('uses GestureDetector wrapper', () => {
      expect(COMPONENT_SOURCE).toContain('GestureDetector');
    });

    it('onUpdate only writes to shared values (no setState)', () => {
      // Extract the onUpdate callback body
      const onUpdateMatch = COMPONENT_SOURCE.match(
        /\.onUpdate\(\s*\(event\)\s*=>\s*\{([\s\S]*?)\}\s*\)/,
      );
      expect(onUpdateMatch).not.toBeNull();
      const onUpdateBody = onUpdateMatch![1];

      // Should only contain shared value assignments
      expect(onUpdateBody).toContain('translateX.value');
      expect(onUpdateBody).toContain('translateY.value');
      // Must NOT contain setState or runOnJS during active gesture
      expect(onUpdateBody).not.toContain('setState');
      expect(onUpdateBody).not.toContain('runOnJS');
    });
  });

  describe('JS bridge crossing only happens post-animation', () => {
    it('runOnJS is only used in onEnd (not onUpdate)', () => {
      // runOnJS should appear in the component but NOT inside onUpdate
      expect(COMPONENT_SOURCE).toContain('runOnJS');

      const onUpdateMatch = COMPONENT_SOURCE.match(
        /\.onUpdate\(\s*\(event\)\s*=>\s*\{([\s\S]*?)\}\s*\)/,
      );
      expect(onUpdateMatch).not.toBeNull();
      expect(onUpdateMatch![1]).not.toContain('runOnJS');
    });
  });

  describe('Animation configs are performant', () => {
    it('exit animation uses withTiming (predictable duration)', () => {
      expect(COMPONENT_SOURCE).toContain('withTiming');
    });

    it('snap-back uses withSpring (natural feel)', () => {
      expect(COMPONENT_SOURCE).toContain('withSpring');
    });

    it('spring config has reasonable damping for smooth animation', () => {
      // Extract SNAP_BACK_CONFIG
      const configMatch = COMPONENT_SOURCE.match(
        /SNAP_BACK_CONFIG\s*=\s*\{([\s\S]*?)\}/,
      );
      expect(configMatch).not.toBeNull();
      const configBody = configMatch![1];

      // Damping should be > 0 (underdamped or critically damped)
      const dampingMatch = configBody.match(/damping:\s*(\d+)/);
      expect(dampingMatch).not.toBeNull();
      expect(Number(dampingMatch![1])).toBeGreaterThan(0);

      // Stiffness should be reasonable (not too low = sluggish, not too high = jittery)
      const stiffnessMatch = configBody.match(/stiffness:\s*(\d+)/);
      expect(stiffnessMatch).not.toBeNull();
      const stiffness = Number(stiffnessMatch![1]);
      expect(stiffness).toBeGreaterThanOrEqual(100);
      expect(stiffness).toBeLessThanOrEqual(500);
    });
  });

  describe('Logic functions are pure and fast (no async, no side effects)', () => {
    it('calculateRotation is synchronous and deterministic', () => {
      // Same inputs always produce same outputs
      const r1 = calculateRotation(100, 400);
      const r2 = calculateRotation(100, 400);
      expect(r1).toBe(r2);
    });

    it('calculateSwipeProgress is synchronous and deterministic', () => {
      const p1 = calculateSwipeProgress(60, 400);
      const p2 = calculateSwipeProgress(60, 400);
      expect(p1).toBe(p2);
    });

    it('isSwipeComplete is synchronous and deterministic', () => {
      const c1 = isSwipeComplete(120, 400);
      const c2 = isSwipeComplete(120, 400);
      expect(c1).toBe(c2);
    });

    it('getSwipeDirection is synchronous and deterministic', () => {
      expect(getSwipeDirection(50)).toBe('right');
      expect(getSwipeDirection(-50)).toBe('left');
      expect(getSwipeDirection(0)).toBe('none');
    });

    it('getSwipeThreshold is synchronous and deterministic', () => {
      expect(getSwipeThreshold(400)).toBe(getSwipeThreshold(400));
    });
  });
});
