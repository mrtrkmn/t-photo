// Photo Swipe Reviewer - Settings Repository
// Key-value CRUD operations on the settings table
import { getDatabase } from './database';
import type { Settings } from '../types';

interface SettingRow {
  key: string;
  value: string;
}

const DEFAULT_SETTINGS: Settings = {
  trashRetentionDays: 30,
  sortOrder: 'newest_first',
  summaryDisplayDurationSeconds: 3,
  onboardingCompleted: false,
  privacyNoticeAccepted: false,
};

/**
 * Read a single setting by key. Returns the raw string value or null.
 */
export async function getSetting(key: string): Promise<string | null> {
  const db = getDatabase();
  const row = await db.getFirstAsync<SettingRow>(
    'SELECT key, value FROM settings WHERE key = ?',
    [key],
  );
  return row ? row.value : null;
}

/**
 * Write a single setting (upsert).
 */
export async function setSetting(key: string, value: string): Promise<void> {
  const db = getDatabase();
  await db.runAsync(
    'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
    [key, value],
  );
}

/**
 * Load all settings, filling in defaults for any missing keys.
 */
export async function getAllSettings(): Promise<Settings> {
  const settings = { ...DEFAULT_SETTINGS };

  const retention = await getSetting('trashRetentionDays');
  if (retention !== null) {
    settings.trashRetentionDays = Number(retention) as Settings['trashRetentionDays'];
  }

  const sortOrder = await getSetting('sortOrder');
  if (sortOrder !== null) {
    settings.sortOrder = sortOrder as Settings['sortOrder'];
  }

  const duration = await getSetting('summaryDisplayDurationSeconds');
  if (duration !== null) {
    settings.summaryDisplayDurationSeconds = Number(duration) as Settings['summaryDisplayDurationSeconds'];
  }

  const onboarding = await getSetting('onboardingCompleted');
  if (onboarding !== null) {
    settings.onboardingCompleted = onboarding === 'true';
  }

  const privacy = await getSetting('privacyNoticeAccepted');
  if (privacy !== null) {
    settings.privacyNoticeAccepted = privacy === 'true';
  }

  return settings;
}

export { DEFAULT_SETTINGS };
