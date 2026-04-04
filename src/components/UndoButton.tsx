// Photo Swipe Reviewer - Undo Button Component
import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { canUndo, undo } from '../services/UndoController';
import { useReviewStore } from '../store/useReviewStore';

/**
 * Undo button visible during an active Review_Session.
 * Disabled when canUndo() returns false (no last action to undo).
 * On press: calls undo() from UndoController.
 *
 * Validates: Requirements 6.1
 */
export default function UndoButton() {
  const sessionId = useReviewStore((s) => s.sessionId);
  const lastSwipeAction = useReviewStore((s) => s.lastSwipeAction);

  // Only visible during an active session
  if (sessionId === null) {
    return null;
  }

  const undoAvailable = canUndo();

  const handlePress = async () => {
    if (undoAvailable) {
      await undo();
    }
  };

  return (
    <TouchableOpacity
      style={[styles.button, !undoAvailable && styles.disabled]}
      onPress={handlePress}
      disabled={!undoAvailable}
      accessibilityRole="button"
      accessibilityLabel="Undo last swipe"
      accessibilityState={{ disabled: !undoAvailable }}
      testID="undo-button"
    >
      <Text style={[styles.icon, !undoAvailable && styles.disabledText]}>↩</Text>
      <Text style={[styles.label, !undoAvailable && styles.disabledText]}>Undo</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    gap: 6,
  },
  disabled: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  icon: {
    fontSize: 18,
    color: '#fff',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  disabledText: {
    color: 'rgba(255, 255, 255, 0.4)',
  },
});
