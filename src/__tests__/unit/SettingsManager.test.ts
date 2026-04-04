const mockGetAllSettings = jest.fn();
const mockSetSetting = jest.fn().mockResolvedValue(undefined);

jest.mock('../../persistence/SettingsRepository', () => ({
  getAllSettings: mockGetAllSettings,
  setSetting: mockSetSetting,
  DEFAULT_SETTINGS: {
    trashRetentionDays: 30,
    sortOrder: 'newest_first',
    summaryDisplayDurationSeconds: 3,
    onboardingCompleted: false,
    privacyNoticeAccepted: false,
  },
}));

import {
  loadSettings,
  getTrashRetentionDays,
  getSortOrder,
  getSummaryDisplayDuration,
  getSettings,
  updateSetting,
} from '../../services/SettingsManager';
import type { Settings } from '../../types';

const FULL_SETTINGS: Settings = {
  trashRetentionDays: 30,
  sortOrder: 'newest_first',
  summaryDisplayDurationSeconds: 3,
  onboardingCompleted: false,
  privacyNoticeAccepted: false,
};

describe('SettingsManager', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAllSettings.mockResolvedValue({ ...FULL_SETTINGS });
  });

  describe('loadSettings', () => {
    it('should load settings from the repository', async () => {
      const result = await loadSettings();
      expect(mockGetAllSettings).toHaveBeenCalledTimes(1);
      expect(result).toEqual(FULL_SETTINGS);
    });
  });

  describe('getters', () => {
    it('should return trash retention days from cached settings', async () => {
      await loadSettings();
      expect(getTrashRetentionDays()).toBe(30);
    });

    it('should return sort order from cached settings', async () => {
      await loadSettings();
      expect(getSortOrder()).toBe('newest_first');
    });

    it('should return summary display duration from cached settings', async () => {
      await loadSettings();
      expect(getSummaryDisplayDuration()).toBe(3);
    });

    it('should return a copy of settings', async () => {
      await loadSettings();
      const s = getSettings();
      expect(s).toEqual(FULL_SETTINGS);
      // Mutating the returned object should not affect the cache
      s.trashRetentionDays = 7;
      expect(getTrashRetentionDays()).toBe(30);
    });
  });

  describe('updateSetting', () => {
    it('should persist the setting and update the cache', async () => {
      await loadSettings();
      await updateSetting('trashRetentionDays', 14);

      expect(mockSetSetting).toHaveBeenCalledWith('trashRetentionDays', '14');
      expect(getTrashRetentionDays()).toBe(14);
    });

    it('should update sort order immediately', async () => {
      await loadSettings();
      await updateSetting('sortOrder', 'oldest_first');

      expect(mockSetSetting).toHaveBeenCalledWith('sortOrder', 'oldest_first');
      expect(getSortOrder()).toBe('oldest_first');
    });

    it('should update summary display duration immediately', async () => {
      await loadSettings();
      await updateSetting('summaryDisplayDurationSeconds', 5);

      expect(mockSetSetting).toHaveBeenCalledWith('summaryDisplayDurationSeconds', '5');
      expect(getSummaryDisplayDuration()).toBe(5);
    });
  });
});
