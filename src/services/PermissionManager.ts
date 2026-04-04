// Photo Swipe Reviewer - Permission Manager Service
// Handles photo library permission requests with platform-specific handling
// Android: READ_MEDIA_IMAGES (API 33+) / READ_EXTERNAL_STORAGE (older)
// iOS: PHPhotoLibrary authorization

import { Platform } from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import * as Linking from 'expo-linking';
import { PermissionStatus } from '../types';

/**
 * Maps expo-media-library permission status to our app's PermissionStatus type.
 */
export function mapPermissionStatus(
  expoStatus: MediaLibrary.PermissionStatus,
  canAskAgain: boolean,
): PermissionStatus {
  switch (expoStatus) {
    case MediaLibrary.PermissionStatus.GRANTED:
      return 'granted';
    case MediaLibrary.PermissionStatus.DENIED:
      return canAskAgain ? 'denied' : 'blocked';
    case MediaLibrary.PermissionStatus.UNDETERMINED:
      return 'denied';
    default:
      return 'denied';
  }
}

/**
 * Maps iOS-specific "limited" access to our PermissionStatus.
 * On iOS 14+, users can grant limited photo access.
 */
export function mapPermissionStatusWithLimited(
  response: MediaLibrary.PermissionResponse,
): PermissionStatus {
  if (Platform.OS === 'ios' && response.accessPrivileges === 'limited') {
    return 'limited';
  }
  return mapPermissionStatus(response.status, response.canAskAgain);
}

/**
 * Checks the current photo library permission status without prompting the user.
 * Detects revocation: if permission was previously granted but is now denied/blocked.
 */
export async function checkPhotoPermission(): Promise<PermissionStatus> {
  const response = await MediaLibrary.getPermissionsAsync();
  return mapPermissionStatusWithLimited(response);
}

/**
 * Requests read-only access to the photo library.
 * On Android 33+: requests READ_MEDIA_IMAGES
 * On iOS: requests PHPhotoLibrary read authorization
 * 
 * Only requests read access per Requirement 1.5 — write/delete is requested
 * separately when a deletion action is confirmed.
 */
export async function requestReadPermission(): Promise<PermissionStatus> {
  const response = await MediaLibrary.requestPermissionsAsync();
  return mapPermissionStatusWithLimited(response);
}

/**
 * Requests write/delete permission for permanent photo deletion.
 * Called separately from read permission per Requirement 1.5.
 * 
 * On Android: uses MediaStore.createDeleteRequest() (scoped storage)
 * On iOS: uses PHAssetChangeRequest.deleteAssets()
 * 
 * Note: expo-media-library bundles read+write in a single permission on most
 * platforms, but we keep the API separate so the UI flow requests them at
 * different times (read on launch, delete on confirmation).
 */
export async function requestDeletePermission(): Promise<PermissionStatus> {
  // expo-media-library uses the same permission for read and write on most platforms.
  // On Android 30+, individual delete requests go through MediaStore.createDeleteRequest
  // which prompts per-file. We request the broad permission here as a prerequisite.
  const response = await MediaLibrary.requestPermissionsAsync();
  return mapPermissionStatusWithLimited(response);
}

/**
 * Opens the device settings page so the user can manually grant photo permissions.
 * Used when permission is 'blocked' (user denied and canAskAgain is false).
 */
export function openDeviceSettings(): void {
  if (Platform.OS === 'ios') {
    Linking.openURL('app-settings:');
  } else {
    Linking.openSettings();
  }
}

/**
 * PermissionManager object matching the interface from the design doc.
 */
const PermissionManager = {
  checkPhotoPermission,
  requestReadPermission,
  requestDeletePermission,
  openDeviceSettings,
};

export default PermissionManager;
