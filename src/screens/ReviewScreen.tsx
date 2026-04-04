import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';
import ProgressBar from '../components/ProgressBar';
import { useReviewStore } from '../store/useReviewStore';
import { isSessionComplete, buildSummaryParams, completeSession } from './ReviewScreen.logic';

type ReviewNavProp = NativeStackNavigationProp<RootStackParamList, 'Review'>;

export default function ReviewScreen() {
  const navigation = useNavigation<ReviewNavProp>();
  const { currentPhotoIndex, totalPhotos, keptCount, trashedCount, sessionId } =
    useReviewStore();

  // Track the session start time. Captured once when the component mounts
  // (or when a new session starts) so it survives re-renders.
  const sessionStartTimeRef = useRef<number>(Date.now());

  // Reset start time when sessionId changes (new session started).
  useEffect(() => {
    if (sessionId) {
      sessionStartTimeRef.current = Date.now();
    }
  }, [sessionId]);

  // Session completion detection: when all photos have been reviewed,
  // mark the session complete and navigate to the summary screen.
  useEffect(() => {
    const state = { currentPhotoIndex, totalPhotos, keptCount, trashedCount, sessionId };

    if (isSessionComplete(state)) {
      completeSession(sessionId!);
      navigation.replace('SessionSummary', buildSummaryParams(state, sessionStartTimeRef.current));
    }
  }, [currentPhotoIndex, totalPhotos, sessionId, keptCount, trashedCount, navigation]);

  return (
    <View style={styles.container}>
      <ProgressBar />
      <View style={styles.content}>
        <Text style={styles.text}>Review Screen</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 18,
    color: '#333',
  },
});
