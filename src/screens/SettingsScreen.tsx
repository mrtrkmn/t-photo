import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import type { Settings, SortOrder } from '../types';
import {
  loadSettings,
  updateSetting,
} from '../services/SettingsManager';

type RetentionDays = Settings['trashRetentionDays'];
type DisplayDuration = Settings['summaryDisplayDurationSeconds'];

const RETENTION_OPTIONS: RetentionDays[] = [7, 14, 30];
const SORT_OPTIONS: { value: SortOrder; label: string }[] = [
  { value: 'newest_first', label: 'Newest First' },
  { value: 'oldest_first', label: 'Oldest First' },
];
const DURATION_OPTIONS: DisplayDuration[] = [2, 3, 5];

function SegmentedControl<T extends string | number>({
  options,
  selectedValue,
  onSelect,
  labelFn,
  testIDPrefix,
}: {
  options: T[];
  selectedValue: T;
  onSelect: (value: T) => void;
  labelFn: (value: T) => string;
  testIDPrefix: string;
}) {
  return (
    <View style={styles.segmentedRow} testID={`${testIDPrefix}-control`}>
      {options.map((option) => {
        const selected = option === selectedValue;
        return (
          <TouchableOpacity
            key={String(option)}
            style={[styles.segment, selected && styles.segmentSelected]}
            onPress={() => onSelect(option)}
            testID={`${testIDPrefix}-${option}`}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={labelFn(option)}
          >
            <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
              {labelFn(option)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function SettingRow({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.settingRow}>
      <Text style={styles.settingLabel}>{label}</Text>
      {description ? <Text style={styles.settingDescription}>{description}</Text> : null}
      <View style={styles.controlContainer}>{children}</View>
    </View>
  );
}

export default function SettingsScreen() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSettings()
      .then((s) => setSettings(s))
      .finally(() => setLoading(false));
  }, []);

  const handleRetentionChange = useCallback(async (value: RetentionDays) => {
    setSettings((prev) => prev ? { ...prev, trashRetentionDays: value } : prev);
    await updateSetting('trashRetentionDays', value);
  }, []);

  const handleSortOrderChange = useCallback(async (value: SortOrder) => {
    setSettings((prev) => prev ? { ...prev, sortOrder: value } : prev);
    await updateSetting('sortOrder', value);
  }, []);

  const handleDurationChange = useCallback(async (value: DisplayDuration) => {
    setSettings((prev) => prev ? { ...prev, summaryDisplayDurationSeconds: value } : prev);
    await updateSetting('summaryDisplayDurationSeconds', value);
  }, []);

  if (loading || !settings) {
    return (
      <View style={styles.centered} testID="settings-loading">
        <ActivityIndicator size="large" color="#666" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      testID="settings-screen"
    >
      <SettingRow
        label="Trash Retention Period"
        description="How long trashed photos are kept before permanent deletion"
      >
        <SegmentedControl
          options={RETENTION_OPTIONS}
          selectedValue={settings.trashRetentionDays}
          onSelect={handleRetentionChange}
          labelFn={(v) => `${v} days`}
          testIDPrefix="retention"
        />
      </SettingRow>

      <SettingRow
        label="Photo Sort Order"
        description="Order in which photos appear during review"
      >
        <SegmentedControl
          options={SORT_OPTIONS.map((o) => o.value)}
          selectedValue={settings.sortOrder}
          onSelect={handleSortOrderChange}
          labelFn={(v) => SORT_OPTIONS.find((o) => o.value === v)?.label ?? v}
          testIDPrefix="sort-order"
        />
      </SettingRow>

      <SettingRow
        label="Summary Display Duration"
        description="How long the AI summary toast is shown after keeping a photo"
      >
        <SegmentedControl
          options={DURATION_OPTIONS}
          selectedValue={settings.summaryDisplayDurationSeconds}
          onSelect={handleDurationChange}
          labelFn={(v) => `${v}s`}
          testIDPrefix="duration"
        />
      </SettingRow>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  content: {
    padding: 16,
  },
  centered: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingRow: {
    marginBottom: 24,
  },
  settingLabel: {
    fontSize: 17,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  settingDescription: {
    fontSize: 13,
    color: '#888',
    marginBottom: 10,
  },
  controlContainer: {
    marginTop: 4,
  },
  segmentedRow: {
    flexDirection: 'row',
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  segment: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  segmentSelected: {
    backgroundColor: '#4CAF50',
  },
  segmentText: {
    fontSize: 14,
    color: '#555',
    fontWeight: '500',
  },
  segmentTextSelected: {
    color: '#fff',
    fontWeight: '600',
  },
});
