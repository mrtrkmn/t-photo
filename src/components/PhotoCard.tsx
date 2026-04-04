import React from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import FastImage from 'react-native-fast-image';
import { PhotoItem } from '../types';
import { formatDateLabel } from './PhotoCard.logic';

export interface PhotoCardProps {
  photo: PhotoItem;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
export const CARD_WIDTH = SCREEN_WIDTH * 0.9;
export const CARD_HEIGHT = SCREEN_HEIGHT * 0.7;

/**
 * Displays a single photo as a card, centered on screen, with the image
 * scaled to fit while preserving aspect ratio. Shows a date-taken overlay
 * label at the bottom of the card when available.
 *
 * Requirement 3.1: Display exactly one PhotoCard at a time, centered on screen,
 * showing the full photo scaled to fit within the card bounds while preserving aspect ratio.
 *
 * Requirement 3.2: Display the photo date taken (if available) as a small overlay label.
 */
export default function PhotoCard({ photo }: PhotoCardProps) {
  const dateLabel = formatDateLabel(photo.dateTaken);

  return (
    <View
      style={styles.card}
      accessibilityRole="image"
      accessibilityLabel={
        dateLabel
          ? `Photo taken on ${dateLabel}`
          : 'Photo with no date information'
      }
    >
      <FastImage
        source={{ uri: photo.uri, priority: FastImage.priority.high }}
        style={styles.image}
        resizeMode={FastImage.resizeMode.contain}
      />
      {dateLabel && (
        <View style={styles.dateOverlay}>
          <Text style={styles.dateText}>{dateLabel}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000',
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  dateOverlay: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  dateText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '500',
  },
});
