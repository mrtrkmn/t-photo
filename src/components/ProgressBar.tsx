// Photo Swipe Reviewer - Progress Bar Component
// Validates: Requirement 10.1 - Display a progress indicator showing reviewed count / total count during active session

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useReviewStore } from '../store/useReviewStore';

export default function ProgressBar() {
  const currentPhotoIndex = useReviewStore((s) => s.currentPhotoIndex);
  const totalPhotos = useReviewStore((s) => s.totalPhotos);
  const sessionId = useReviewStore((s) => s.sessionId);

  if (!sessionId || totalPhotos === 0) {
    return null;
  }

  const progress = totalPhotos > 0 ? currentPhotoIndex / totalPhotos : 0;

  return (
    <View style={styles.container}>
      <Text style={styles.text}>
        {currentPhotoIndex} / {totalPhotos} reviewed
      </Text>
      <View style={styles.trackBar}>
        <View style={[styles.fillBar, { width: `${progress * 100}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  text: {
    fontSize: 14,
    color: '#555',
    marginBottom: 4,
    textAlign: 'center',
  },
  trackBar: {
    height: 6,
    backgroundColor: '#e0e0e0',
    borderRadius: 3,
    overflow: 'hidden',
  },
  fillBar: {
    height: '100%',
    backgroundColor: '#4caf50',
    borderRadius: 3,
  },
});
