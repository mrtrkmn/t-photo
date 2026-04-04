/**
 * SummaryToast - Overlay notification that displays a photo summary.
 *
 * Shows a brief toast notification when the SummaryGenerator completes
 * analysis of a kept photo. Auto-dismisses after a configurable duration
 * (2, 3, or 5 seconds). Uses react-native-reanimated for smooth
 * fade-in/fade-out animation.
 *
 * Non-blocking: uses pointerEvents="none" so swipe gestures pass through.
 *
 * Validates: Requirement 7.5 - Display summary as a brief toast that
 * auto-dismisses after configurable duration.
 * Validates: Requirement 14.1 - Summary display duration (2, 3, or 5 seconds).
 */

import React, { useEffect, useCallback } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS,
  Easing,
} from 'react-native-reanimated';

const FADE_IN_DURATION = 300;
const FADE_OUT_DURATION = 400;

export interface SummaryToastProps {
  /** The summary text to display. Pass null or empty string to hide. */
  summary: string | null;
  /** Auto-dismiss duration in seconds (2, 3, or 5). */
  durationSeconds: 2 | 3 | 5;
  /** Called when the toast finishes dismissing. */
  onDismiss?: () => void;
}

export default function SummaryToast({
  summary,
  durationSeconds,
  onDismiss,
}: SummaryToastProps) {
  const opacity = useSharedValue(0);

  const handleDismissComplete = useCallback(() => {
    onDismiss?.();
  }, [onDismiss]);

  useEffect(() => {
    if (!summary) {
      opacity.value = 0;
      return;
    }

    // Fade in
    opacity.value = withTiming(1, {
      duration: FADE_IN_DURATION,
      easing: Easing.out(Easing.ease),
    });

    // Schedule fade out after display duration
    const timer = setTimeout(() => {
      opacity.value = withTiming(
        0,
        {
          duration: FADE_OUT_DURATION,
          easing: Easing.in(Easing.ease),
        },
        (finished) => {
          if (finished) {
            runOnJS(handleDismissComplete)();
          }
        },
      );
    }, durationSeconds * 1000);

    return () => {
      clearTimeout(timer);
    };
  }, [summary, durationSeconds, opacity, handleDismissComplete]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  if (!summary) {
    return null;
  }

  return (
    <Animated.View
      style={[styles.container, animatedStyle]}
      pointerEvents="none"
      testID="summary-toast"
      accessibilityRole="alert"
      accessibilityLabel={`Photo summary: ${summary}`}
    >
      <Text style={styles.text} numberOfLines={2}>
        {summary}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 120,
    left: 24,
    right: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  text: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
  },
});
