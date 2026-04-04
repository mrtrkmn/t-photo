import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { formatDuration } from './SessionSummaryScreen.logic';

type Props = NativeStackScreenProps<RootStackParamList, 'SessionSummary'>;

export default function SessionSummaryScreen({ route, navigation }: Props) {
  const { totalReviewed, keptCount, trashedCount, sessionStartTime } = route.params;
  const duration = Date.now() - sessionStartTime;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Session Complete 🎉</Text>

      <View style={styles.statsContainer}>
        <StatRow label="Total Reviewed" value={totalReviewed} testID="stat-total" />
        <StatRow label="Kept" value={keptCount} color="#4CAF50" testID="stat-kept" />
        <StatRow label="Trashed" value={trashedCount} color="#F44336" testID="stat-trashed" />
        <View style={styles.divider} />
        <View style={styles.statRow}>
          <Text style={styles.statLabel}>Duration</Text>
          <Text style={styles.statValue} testID="stat-duration">
            {formatDuration(duration)}
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.button}
        onPress={() => navigation.replace('Review')}
        testID="start-new-session-button"
        accessibilityRole="button"
        accessibilityLabel="Start New Session"
      >
        <Text style={styles.buttonText}>Start New Session</Text>
      </TouchableOpacity>
    </View>
  );
}

function StatRow({
  label,
  value,
  color,
  testID,
}: {
  label: string;
  value: number;
  color?: string;
  testID: string;
}) {
  return (
    <View style={styles.statRow}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, color ? { color } : undefined]} testID={testID}>
        {value}
      </Text>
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
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#333',
    marginBottom: 32,
  },
  statsContainer: {
    width: '100%',
    backgroundColor: '#F9F9F9',
    borderRadius: 16,
    padding: 24,
    marginBottom: 40,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  statLabel: {
    fontSize: 16,
    color: '#666',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
  },
  divider: {
    height: 1,
    backgroundColor: '#E0E0E0',
    marginVertical: 8,
  },
  button: {
    backgroundColor: '#007AFF',
    paddingVertical: 16,
    paddingHorizontal: 48,
    borderRadius: 12,
  },
  buttonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
  },
});
