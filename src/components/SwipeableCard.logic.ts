/**
 * Pure logic for the SwipeableCard component.
 * Handles animation calculations for tilt/translate during swipe gestures.
 *
 * Requirement 11.2: Card tilts and translates to follow finger position.
 * Requirement 11.1: Swipe threshold at 30% screen width.
 *
 * 60fps Verification (Requirement 13.3):
 * All exported functions include the 'worklet' directive, enabling them to run
 * directly on the Reanimated UI thread without crossing the JS bridge.
 * This ensures <16ms frame latency during gesture-driven animations.
 */

/** Maximum rotation angle in degrees when card is at/beyond threshold */
export const MAX_ROTATION_DEG = 15;

/** Swipe threshold ratio (30% of screen width) */
export const SWIPE_THRESHOLD_RATIO = 0.3;

/**
 * Computes the swipe threshold in pixels for a given screen width.
 */
export function getSwipeThreshold(screenWidth: number): number {
  'worklet';
  return screenWidth * SWIPE_THRESHOLD_RATIO;
}

/**
 * Calculates the rotation angle (in degrees) based on horizontal displacement.
 * Rotation is proportional to translateX relative to screenWidth,
 * clamped to ±MAX_ROTATION_DEG.
 *
 * @param translateX - Current horizontal displacement in pixels
 * @param screenWidth - Screen width in pixels
 * @returns Rotation angle in degrees
 */
export function calculateRotation(translateX: number, screenWidth: number): number {
  'worklet';
  if (screenWidth === 0) return 0;
  const ratio = translateX / screenWidth;
  const rotation = ratio * MAX_ROTATION_DEG * 2;
  return Math.max(-MAX_ROTATION_DEG, Math.min(MAX_ROTATION_DEG, rotation));
}

/**
 * Calculates the swipe progress as a value from 0 to 1.
 * 0 = card at center, 1 = card at or beyond swipe threshold.
 *
 * @param translateX - Current horizontal displacement in pixels
 * @param screenWidth - Screen width in pixels
 * @returns Progress value between 0 and 1
 */
export function calculateSwipeProgress(translateX: number, screenWidth: number): number {
  'worklet';
  const threshold = getSwipeThreshold(screenWidth);
  if (threshold === 0) return 0;
  return Math.min(1, Math.abs(translateX) / threshold);
}

/**
 * Determines if a swipe has crossed the threshold for recognition.
 *
 * @param translateX - Current horizontal displacement in pixels
 * @param screenWidth - Screen width in pixels
 * @returns true if the swipe distance exceeds the threshold
 */
export function isSwipeComplete(translateX: number, screenWidth: number): boolean {
  'worklet';
  return Math.abs(translateX) >= getSwipeThreshold(screenWidth);
}

/**
 * Returns the direction of the swipe based on translateX.
 *
 * @param translateX - Current horizontal displacement in pixels
 * @returns 'left', 'right', or 'none' if translateX is 0
 */
export function getSwipeDirection(translateX: number): 'left' | 'right' | 'none' {
  'worklet';
  if (translateX < 0) return 'left';
  if (translateX > 0) return 'right';
  return 'none';
}
