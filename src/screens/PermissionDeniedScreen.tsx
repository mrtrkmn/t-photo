import React, { useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { openDeviceSettings } from '../services/PermissionManager';

/**
 * Displayed when the user denies or revokes photo library access.
 * Explains why photo access is needed and provides a button to open device settings.
 *
 * Requirement 1.3: Display clear explanation + path to device settings.
 * Requirement 1.4: Shown when revocation is detected on app resume.
 */
export default function PermissionDeniedScreen() {
  const handleOpenSettings = useCallback(() => {
    openDeviceSettings();
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.icon}>📷</Text>
      <Text style={styles.title}>Photo Access Required</Text>
      <Text style={styles.description}>
        Photo Swipe Reviewer needs access to your photo library to load and
        display your photos for review. Without this permission, the app cannot
        function.
      </Text>
      <Text style={styles.description}>
        Please grant photo library access in your device settings to continue.
      </Text>
      <TouchableOpacity
        style={styles.button}
        onPress={handleOpenSettings}
        accessibilityRole="button"
        accessibilityLabel="Open device settings to grant photo access"
      >
        <Text style={styles.buttonText}>Open Settings</Text>
      </TouchableOpacity>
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
  icon: {
    fontSize: 64,
    marginBottom: 24,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    color: '#333',
    marginBottom: 16,
    textAlign: 'center',
  },
  description: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 12,
  },
  button: {
    marginTop: 24,
    backgroundColor: '#007AFF',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
  },
  buttonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
  },
});
