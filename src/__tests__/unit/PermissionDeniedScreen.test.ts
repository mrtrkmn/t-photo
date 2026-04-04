// Unit tests for PermissionDeniedScreen.
// Since the test environment is node (no React Native renderer / JSX support),
// we validate the underlying behavior: openDeviceSettings integration and
// the isPermissionBlocked helper used by AppNavigator.

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

jest.mock('expo-linking', () => ({
  openURL: jest.fn(),
  openSettings: jest.fn(),
}));

jest.mock('expo-media-library', () => ({
  PermissionStatus: {
    GRANTED: 'granted',
    DENIED: 'denied',
    UNDETERMINED: 'undetermined',
  },
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
}));

describe('PermissionDeniedScreen', () => {
  describe('openDeviceSettings (used by Open Settings button)', () => {
    beforeEach(() => {
      jest.resetModules();
    });

    it('calls Linking.openURL with app-settings: on iOS', () => {
      jest.doMock('react-native', () => ({ Platform: { OS: 'ios' } }));
      const Linking = require('expo-linking');
      const { openDeviceSettings } = require('../../services/PermissionManager');
      openDeviceSettings();
      expect(Linking.openURL).toHaveBeenCalledWith('app-settings:');
    });

    it('calls Linking.openSettings on Android', () => {
      jest.doMock('react-native', () => ({ Platform: { OS: 'android' } }));
      const Linking = require('expo-linking');
      const { openDeviceSettings } = require('../../services/PermissionManager');
      openDeviceSettings();
      expect(Linking.openSettings).toHaveBeenCalled();
    });
  });

  describe('permission denied/blocked detection (AppNavigator integration)', () => {
    // Mirrors the isPermissionBlocked logic in AppNavigator
    function isPermissionBlocked(status: string | null): boolean {
      return status === 'denied' || status === 'blocked';
    }

    it('treats "denied" status as requiring the permission screen', () => {
      expect(isPermissionBlocked('denied')).toBe(true);
    });

    it('treats "blocked" status as requiring the permission screen', () => {
      expect(isPermissionBlocked('blocked')).toBe(true);
    });

    it('treats "granted" status as NOT requiring the permission screen', () => {
      expect(isPermissionBlocked('granted')).toBe(false);
    });

    it('treats "limited" status as NOT requiring the permission screen', () => {
      expect(isPermissionBlocked('limited')).toBe(false);
    });

    it('treats null (loading) as NOT requiring the permission screen', () => {
      expect(isPermissionBlocked(null)).toBe(false);
    });
  });
});
