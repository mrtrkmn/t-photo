import { useEffect, useRef, useCallback, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { checkPhotoPermission } from '../services/PermissionManager';
import { PermissionStatus } from '../types';

/**
 * Hook that monitors photo library permission status.
 *
 * - Checks permission on mount.
 * - Re-checks permission every time the app returns to the foreground
 *   (AppState transitions from background/inactive → active).
 *
 * This satisfies Requirement 1.4: detect revocation on next app launch /
 * resume and prompt the user to re-grant access.
 */
export function usePermissionMonitor() {
  const [permissionStatus, setPermissionStatus] = useState<PermissionStatus | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  const recheckPermission = useCallback(async () => {
    const status = await checkPhotoPermission();
    setPermissionStatus(status);
  }, []);

  useEffect(() => {
    // Initial check on mount
    recheckPermission();

    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      // Re-check when app comes back to foreground
      if (
        (appStateRef.current === 'background' || appStateRef.current === 'inactive') &&
        nextAppState === 'active'
      ) {
        recheckPermission();
      }
      appStateRef.current = nextAppState;
    });

    return () => {
      subscription.remove();
    };
  }, [recheckPermission]);

  return { permissionStatus, recheckPermission };
}
