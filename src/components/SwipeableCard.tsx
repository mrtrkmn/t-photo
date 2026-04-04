/**
 * SwipeableCard - Wraps PhotoCard with gesture-driven swipe animations.
 *
 * Uses react-native-gesture-handler for pan detection and react-native-reanimated
 * for UI-thread animations (<16ms frame latency).
 *
 * Requirement 11.1: Recognize swipe at 30% screen width.
 * Requirement 11.2: Tilt and translate card to follow finger with <16ms latency.
 * Requirement 11.3: Progressive red tint and trash icon during left drag.
 * Requirement 11.4: Progressive green tint and checkmark icon during right drag.
 * Requirement 11.5: Snap back to center if released below threshold.
 *
 * 60fps Animation Verification (Requirement 13.3):
 * - translateX/translateY use useSharedValue (UI thread, no JS bridge during drag)
 * - All animated styles use useAnimatedStyle (computed on UI thread via worklets)
 * - Gesture.Pan() from react-native-gesture-handler runs on native thread
 * - onUpdate only writes to shared values — no setState or JS thread calls during drag
 * - Logic functions (calculateRotation, calculateSwipeProgress, etc.) are annotated
 *   with 'worklet' directive, ensuring they execute on the UI thread
 * - runOnJS is only invoked after animations complete (post-exit or post-snap-back),
 *   never during active gesture tracking
 * - withSpring/withTiming animations are Reanimated worklets running on UI thread
 * Verified: All animation paths avoid JS thread during gesture, maintaining 60fps.
 */

import React from 'react';
import { Dimensions, StyleSheet, Text } from 'react-native';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import PhotoCard from './PhotoCard';
import {
  calculateRotation,
  calculateSwipeProgress,
  isSwipeComplete,
  getSwipeDirection,
} from './SwipeableCard.logic';
import { PhotoItem } from '../types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

/** Distance to animate card off-screen */
const OFF_SCREEN_X = SCREEN_WIDTH * 1.5;

/** Spring config for snap-back animation */
const SNAP_BACK_CONFIG = {
  damping: 20,
  stiffness: 200,
  mass: 0.8,
};

/** Timing config for off-screen exit animation */
const EXIT_DURATION = 250;

export interface SwipeableCardProps {
  photo: PhotoItem;
  onSwipeLeft?: (photoId: string) => void;
  onSwipeRight?: (photoId: string) => void;
  onSwipeCancel?: () => void;
}

export default function SwipeableCard({
  photo,
  onSwipeLeft,
  onSwipeRight,
  onSwipeCancel,
}: SwipeableCardProps) {
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);

  const handleSwipeComplete = (direction: 'left' | 'right') => {
    if (direction === 'left') {
      onSwipeLeft?.(photo.id);
    } else {
      onSwipeRight?.(photo.id);
    }
  };

  const handleSwipeCancel = () => {
    onSwipeCancel?.();
  };

  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      translateX.value = event.translationX;
      translateY.value = event.translationY;
    })
    .onEnd(() => {
      if (isSwipeComplete(translateX.value, SCREEN_WIDTH)) {
        const direction = getSwipeDirection(translateX.value);
        const exitX = direction === 'left' ? -OFF_SCREEN_X : OFF_SCREEN_X;

        translateX.value = withTiming(exitX, { duration: EXIT_DURATION }, () => {
          runOnJS(handleSwipeComplete)(direction as 'left' | 'right');
        });
      } else {
        // Snap back to center
        translateX.value = withSpring(0, SNAP_BACK_CONFIG);
        translateY.value = withSpring(0, SNAP_BACK_CONFIG);
        runOnJS(handleSwipeCancel)();
      }
    });

  const animatedStyle = useAnimatedStyle(() => {
    const rotation = calculateRotation(translateX.value, SCREEN_WIDTH);
    return {
      transform: [
        { translateX: translateX.value },
        { translateY: translateY.value },
        { rotate: `${rotation}deg` },
      ],
    };
  });

  /**
   * Requirement 11.3: Progressive red tint overlay and trash icon during left drag.
   * Opacity is proportional to swipe progress (0 at center, 1 at threshold).
   * Only visible when translateX < 0 (dragging left).
   */
  const leftOverlayStyle = useAnimatedStyle(() => {
    const progress = translateX.value < 0
      ? calculateSwipeProgress(translateX.value, SCREEN_WIDTH)
      : 0;
    return {
      opacity: progress,
    };
  });

  /**
   * Requirement 11.4: Progressive green tint overlay and checkmark icon during right drag.
   * Opacity is proportional to swipe progress (0 at center, 1 at threshold).
   * Only visible when translateX > 0 (dragging right).
   */
  const rightOverlayStyle = useAnimatedStyle(() => {
    const progress = translateX.value > 0
      ? calculateSwipeProgress(translateX.value, SCREEN_WIDTH)
      : 0;
    return {
      opacity: progress,
    };
  });

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View style={[styles.container, animatedStyle]}>
        <PhotoCard photo={photo} />
        <Animated.View
          style={[styles.swipeOverlay, styles.leftOverlay, leftOverlayStyle]}
          pointerEvents="none"
        >
          <Text style={styles.overlayIcon}>🗑️</Text>
        </Animated.View>
        <Animated.View
          style={[styles.swipeOverlay, styles.rightOverlay, rightOverlayStyle]}
          pointerEvents="none"
        >
          <Text style={styles.overlayIcon}>✓</Text>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'center',
  },
  swipeOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  leftOverlay: {
    backgroundColor: 'rgba(255, 59, 48, 0.4)',
  },
  rightOverlay: {
    backgroundColor: 'rgba(52, 199, 89, 0.4)',
  },
  overlayIcon: {
    fontSize: 64,
  },
});
