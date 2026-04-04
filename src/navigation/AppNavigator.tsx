import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import OnboardingScreen from '../screens/OnboardingScreen';
import ReviewScreen from '../screens/ReviewScreen';
import RecentlyDeletedScreen from '../screens/RecentlyDeletedScreen';
import SettingsScreen from '../screens/SettingsScreen';
import SessionSummaryScreen from '../screens/SessionSummaryScreen';
import PermissionDeniedScreen from '../screens/PermissionDeniedScreen';
import { usePermissionMonitor } from '../hooks/usePermissionMonitor';

export type SessionSummaryParams = {
  totalReviewed: number;
  keptCount: number;
  trashedCount: number;
  sessionStartTime: number; // epoch ms
};

export type RootStackParamList = {
  Onboarding: undefined;
  Review: undefined;
  RecentlyDeleted: undefined;
  Settings: undefined;
  SessionSummary: SessionSummaryParams;
  PermissionDenied: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * Determines whether the permission-denied screen should be shown.
 * 'denied' = user dismissed the prompt but can be asked again (still show denied screen
 *            so they understand why access is needed).
 * 'blocked' = user denied and canAskAgain is false — must go to settings.
 */
function isPermissionBlocked(status: string | null): boolean {
  return status === 'denied' || status === 'blocked';
}

export default function AppNavigator() {
  const { permissionStatus } = usePermissionMonitor();

  // While we're still checking permission (null), show the normal flow.
  // Once we know it's denied/blocked, redirect to the explanation screen.
  const showPermissionDenied = isPermissionBlocked(permissionStatus);

  return (
    <Stack.Navigator
      initialRouteName="Onboarding"
      screenOptions={{
        headerShown: true,
        headerBackTitle: 'Back',
      }}
    >
      {showPermissionDenied ? (
        <Stack.Screen
          name="PermissionDenied"
          component={PermissionDeniedScreen}
          options={{ title: 'Permission Required', headerBackVisible: false }}
        />
      ) : (
        <>
          <Stack.Screen
            name="Onboarding"
            component={OnboardingScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="Review"
            component={ReviewScreen}
            options={{ title: 'Review Photos', headerBackVisible: false }}
          />
          <Stack.Screen
            name="RecentlyDeleted"
            component={RecentlyDeletedScreen}
            options={{ title: 'Recently Deleted' }}
          />
          <Stack.Screen
            name="Settings"
            component={SettingsScreen}
            options={{ title: 'Settings' }}
          />
          <Stack.Screen
            name="SessionSummary"
            component={SessionSummaryScreen}
            options={{ title: 'Session Summary', headerBackVisible: false }}
          />
        </>
      )}
    </Stack.Navigator>
  );
}
