import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { getEmptyGalleryMessage } from './EmptyGalleryState.logic';

/**
 * Displayed when the device gallery contains zero photos.
 * Shows a friendly message indicating no photos are available for review.
 *
 * Requirement 2.6: If the device gallery contains zero photos, display an
 * empty state message indicating no photos are available for review.
 */
export default function EmptyGalleryState() {
  const { title, description } = getEmptyGalleryMessage();

  return (
    <View
      style={styles.container}
      accessibilityRole="summary"
      accessibilityLabel="No photos available for review"
    >
      <Text style={styles.icon}>🖼️</Text>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  icon: {
    fontSize: 64,
    marginBottom: 24,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    color: '#333',
    marginBottom: 16,
    textAlign: 'center',
  },
  description: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 24,
  },
});
