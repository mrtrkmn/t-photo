// Photo Swipe Reviewer - Settings Manager Service
// Typed accessors for user preferences, backed by SettingsRepository
import type { Settings, SortOrder } from '../types';
import {
  getAllSettings,
  setSetting,
  DEFAULT_SETTINGS,
} from '../persistence/SettingsRepository';

let cachedSettings: Settings = { ...DEFAULT_SETTINGS };

/**
 * Load settings from the database into the in-memory cache.
 * Call once at app startup.
 */
export async function loadSettings(): Promise<Settings> {
  cachedSettings = await getAllSettings();
  return cachedSettings;
}

/**
 * Get the current trash retention period in days.
 */
export function getTrashRetentionDays(): number {
  return cachedSettings.trashRetentionDays;
}

/**
 * Get the current photo sort order.
 */
export function getSortOrder(): SortOrder {
  return cachedSettings.sortOrder;
}

/**
 * Get the summary display duration in seconds.
 */
export function getSummaryDisplayDuration(): number {
  return cachedSettings.summaryDisplayDurationSeconds;
}

/**
 * Get the full cached settings object.
 */
export function getSettings(): Settings {
  return { ...cachedSettings };
}

/**
 * Update a single setting. Persists to DB and updates the in-memory cache.
 * Changes take effect immediately.
 */
export async function updateSetting<K extends keyof Settings>(
  key: K,
  value: Settings[K],
): Promise<void> {
  await setSetting(key, String(value));
  cachedSettings = { ...cachedSettings, [key]: value };
}
