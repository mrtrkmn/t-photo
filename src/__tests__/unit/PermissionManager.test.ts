import { PermissionStatus as ExpoPermissionStatus } from 'expo-media-library';
import { mapPermissionStatus, mapPermissionStatusWithLimited } from '../../services/PermissionManager';

// Mock Platform
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

// Mock expo-media-library
jest.mock('expo-media-library', () => {
  const PermissionStatus = {
    GRANTED: 'granted',
    DENIED: 'denied',
    UNDETERMINED: 'undetermined',
  };
  return {
    PermissionStatus,
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
  };
});

// Mock expo-linking
jest.mock('expo-linking', () => ({
  openURL: jest.fn(),
  openSettings: jest.fn(),
}));

describe('PermissionManager', () => {
  describe('mapPermissionStatus', () => {
    it('maps GRANTED to granted', () => {
      expect(mapPermissionStatus('granted' as ExpoPermissionStatus, true)).toBe('granted');
    });

    it('maps DENIED with canAskAgain=true to denied', () => {
      expect(mapPermissionStatus('denied' as ExpoPermissionStatus, true)).toBe('denied');
    });

    it('maps DENIED with canAskAgain=false to blocked', () => {
      expect(mapPermissionStatus('denied' as ExpoPermissionStatus, false)).toBe('blocked');
    });

    it('maps UNDETERMINED to denied', () => {
      expect(mapPermissionStatus('undetermined' as ExpoPermissionStatus, true)).toBe('denied');
    });
  });

  describe('mapPermissionStatusWithLimited', () => {
    it('returns limited for iOS with limited accessPrivileges', () => {
      const response = {
        status: 'granted' as ExpoPermissionStatus,
        canAskAgain: true,
        granted: true,
        expires: 'never' as const,
        accessPrivileges: 'limited' as const,
      };
      expect(mapPermissionStatusWithLimited(response)).toBe('limited');
    });

    it('returns granted for iOS with all accessPrivileges', () => {
      const response = {
        status: 'granted' as ExpoPermissionStatus,
        canAskAgain: true,
        granted: true,
        expires: 'never' as const,
        accessPrivileges: 'all' as const,
      };
      expect(mapPermissionStatusWithLimited(response)).toBe('granted');
    });

    it('returns denied for iOS with none accessPrivileges', () => {
      const response = {
        status: 'denied' as ExpoPermissionStatus,
        canAskAgain: true,
        granted: false,
        expires: 'never' as const,
        accessPrivileges: 'none' as const,
      };
      expect(mapPermissionStatusWithLimited(response)).toBe('denied');
    });
  });

  describe('checkPhotoPermission', () => {
    it('returns the mapped permission status from getPermissionsAsync', async () => {
      const MediaLibrary = require('expo-media-library');
      MediaLibrary.getPermissionsAsync.mockResolvedValue({
        status: 'granted',
        canAskAgain: true,
        granted: true,
        expires: 'never',
        accessPrivileges: 'all',
      });

      const { checkPhotoPermission } = require('../../services/PermissionManager');
      const result = await checkPhotoPermission();
      expect(result).toBe('granted');
    });

    it('detects revoked permission (denied after previously granted)', async () => {
      const MediaLibrary = require('expo-media-library');
      MediaLibrary.getPermissionsAsync.mockResolvedValue({
        status: 'denied',
        canAskAgain: false,
        granted: false,
        expires: 'never',
        accessPrivileges: 'none',
      });

      const { checkPhotoPermission } = require('../../services/PermissionManager');
      const result = await checkPhotoPermission();
      expect(result).toBe('blocked');
    });
  });

  describe('requestReadPermission', () => {
    it('requests and returns the mapped permission status', async () => {
      const MediaLibrary = require('expo-media-library');
      MediaLibrary.requestPermissionsAsync.mockResolvedValue({
        status: 'granted',
        canAskAgain: true,
        granted: true,
        expires: 'never',
        accessPrivileges: 'all',
      });

      const { requestReadPermission } = require('../../services/PermissionManager');
      const result = await requestReadPermission();
      expect(result).toBe('granted');
      expect(MediaLibrary.requestPermissionsAsync).toHaveBeenCalled();
    });
  });

  describe('requestDeletePermission', () => {
    it('requests and returns the mapped permission status', async () => {
      const MediaLibrary = require('expo-media-library');
      MediaLibrary.requestPermissionsAsync.mockResolvedValue({
        status: 'granted',
        canAskAgain: true,
        granted: true,
        expires: 'never',
        accessPrivileges: 'all',
      });

      const { requestDeletePermission } = require('../../services/PermissionManager');
      const result = await requestDeletePermission();
      expect(result).toBe('granted');
    });
  });

  describe('openDeviceSettings', () => {
    beforeEach(() => {
      jest.resetModules();
    });

    it('opens app-settings: URL on iOS', () => {
      jest.doMock('react-native', () => ({
        Platform: { OS: 'ios' },
      }));
      const Linking = require('expo-linking');
      const { openDeviceSettings } = require('../../services/PermissionManager');
      openDeviceSettings();
      expect(Linking.openURL).toHaveBeenCalledWith('app-settings:');
    });

    it('opens device settings on Android', () => {
      jest.doMock('react-native', () => ({
        Platform: { OS: 'android' },
      }));
      const Linking = require('expo-linking');
      const { openDeviceSettings } = require('../../services/PermissionManager');
      openDeviceSettings();
      expect(Linking.openSettings).toHaveBeenCalled();
    });
  });
});
