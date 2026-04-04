const mockRunAsync = jest.fn().mockResolvedValue({ changes: 1 });
const mockGetFirstAsync = jest.fn().mockResolvedValue(null);
const mockDb = {
  runAsync: mockRunAsync,
  getFirstAsync: mockGetFirstAsync,
  execAsync: jest.fn().mockResolvedValue(undefined),
  closeAsync: jest.fn().mockResolvedValue(undefined),
};

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue(mockDb),
}));

import { initDatabase, closeDatabase } from '../../persistence/database';
import {
  getSetting,
  setSetting,
  getAllSettings,
  DEFAULT_SETTINGS,
} from '../../persistence/SettingsRepository';

describe('SettingsRepository', () => {
  beforeEach(async () => {
    await closeDatabase();
    await initDatabase();
    jest.clearAllMocks();
  });

  describe('getSetting', () => {
    it('should query the settings table by key', async () => {
      mockGetFirstAsync.mockResolvedValueOnce(null);
      await getSetting('trashRetentionDays');

      expect(mockGetFirstAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockGetFirstAsync.mock.calls[0];
      expect(sql).toContain('SELECT');
      expect(sql).toContain('FROM settings');
      expect(sql).toContain('WHERE key = ?');
      expect(params).toEqual(['trashRetentionDays']);
    });

    it('should return the value when a setting exists', async () => {
      mockGetFirstAsync.mockResolvedValueOnce({ key: 'sortOrder', value: 'oldest_first' });
      const result = await getSetting('sortOrder');
      expect(result).toBe('oldest_first');
    });

    it('should return null when a setting does not exist', async () => {
      mockGetFirstAsync.mockResolvedValueOnce(null);
      const result = await getSetting('nonexistent');
      expect(result).toBeNull();
    });
  });

  describe('setSetting', () => {
    it('should upsert a setting with INSERT OR REPLACE', async () => {
      await setSetting('trashRetentionDays', '14');

      expect(mockRunAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockRunAsync.mock.calls[0];
      expect(sql).toContain('INSERT OR REPLACE INTO settings');
      expect(params).toEqual(['trashRetentionDays', '14']);
    });
  });

  describe('getAllSettings', () => {
    it('should return defaults when no settings are stored', async () => {
      mockGetFirstAsync.mockResolvedValue(null);
      const settings = await getAllSettings();
      expect(settings).toEqual(DEFAULT_SETTINGS);
    });

    it('should override defaults with stored values', async () => {
      mockGetFirstAsync
        .mockResolvedValueOnce({ key: 'trashRetentionDays', value: '7' })
        .mockResolvedValueOnce({ key: 'sortOrder', value: 'oldest_first' })
        .mockResolvedValueOnce({ key: 'summaryDisplayDurationSeconds', value: '5' })
        .mockResolvedValueOnce({ key: 'onboardingCompleted', value: 'true' })
        .mockResolvedValueOnce({ key: 'privacyNoticeAccepted', value: 'true' });

      const settings = await getAllSettings();
      expect(settings.trashRetentionDays).toBe(7);
      expect(settings.sortOrder).toBe('oldest_first');
      expect(settings.summaryDisplayDurationSeconds).toBe(5);
      expect(settings.onboardingCompleted).toBe(true);
      expect(settings.privacyNoticeAccepted).toBe(true);
    });

    it('should handle partial stored settings', async () => {
      mockGetFirstAsync
        .mockResolvedValueOnce({ key: 'trashRetentionDays', value: '14' })
        .mockResolvedValueOnce(null)  // sortOrder not set
        .mockResolvedValueOnce(null)  // duration not set
        .mockResolvedValueOnce(null)  // onboarding not set
        .mockResolvedValueOnce(null); // privacy not set

      const settings = await getAllSettings();
      expect(settings.trashRetentionDays).toBe(14);
      expect(settings.sortOrder).toBe('newest_first');
      expect(settings.summaryDisplayDurationSeconds).toBe(3);
    });
  });
});
