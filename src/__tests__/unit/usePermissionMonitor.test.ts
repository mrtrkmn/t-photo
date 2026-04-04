// Unit tests for usePermissionMonitor hook.
// Validates that the hook checks permission on mount and re-checks on app resume.

let appStateListeners: Array<(state: string) => void> = [];

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  AppState: {
    currentState: 'active',
    addEventListener: jest.fn((event: string, handler: (state: string) => void) => {
      appStateListeners.push(handler);
      return { remove: jest.fn() };
    }),
  },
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

jest.mock('expo-linking', () => ({
  openURL: jest.fn(),
  openSettings: jest.fn(),
}));

// Track state updates from the hook
let capturedSetState: jest.Mock;
let capturedEffectCleanups: Array<() => void> = [];
let capturedEffectCallbacks: Array<() => void | (() => void)> = [];

jest.mock('react', () => ({
  useState: (initial: any) => {
    capturedSetState = jest.fn();
    return [initial, capturedSetState];
  },
  useRef: (initial: any) => ({ current: initial }),
  useCallback: (fn: any) => fn,
  useEffect: (cb: () => void | (() => void)) => {
    capturedEffectCallbacks.push(cb);
  },
}));

describe('usePermissionMonitor', () => {
  beforeEach(() => {
    appStateListeners = [];
    capturedEffectCallbacks = [];
    jest.clearAllMocks();
  });

  it('calls checkPhotoPermission on mount via useEffect', async () => {
    const MediaLibrary = require('expo-media-library');
    MediaLibrary.getPermissionsAsync.mockResolvedValue({
      status: 'granted',
      canAskAgain: true,
      granted: true,
      expires: 'never',
      accessPrivileges: 'all',
    });

    const { usePermissionMonitor } = require('../../hooks/usePermissionMonitor');
    const result = usePermissionMonitor();

    // permissionStatus starts as null (initial state)
    expect(result.permissionStatus).toBeNull();

    // Execute the effect callback
    if (capturedEffectCallbacks.length > 0) {
      capturedEffectCallbacks[0]();
    }

    // Wait for the async checkPhotoPermission to resolve
    await new Promise((r) => setTimeout(r, 10));

    expect(MediaLibrary.getPermissionsAsync).toHaveBeenCalled();
    expect(capturedSetState).toHaveBeenCalledWith('granted');
  });

  it('re-checks permission when app transitions from background to active', async () => {
    const MediaLibrary = require('expo-media-library');
    MediaLibrary.getPermissionsAsync.mockResolvedValue({
      status: 'denied',
      canAskAgain: false,
      granted: false,
      expires: 'never',
      accessPrivileges: 'none',
    });

    const { usePermissionMonitor } = require('../../hooks/usePermissionMonitor');
    usePermissionMonitor();

    // Execute the effect to register the AppState listener
    if (capturedEffectCallbacks.length > 0) {
      capturedEffectCallbacks[0]();
    }

    // Simulate background → active transition
    expect(appStateListeners.length).toBeGreaterThan(0);

    // First set appState to background
    const { AppState } = require('react-native');
    // The ref starts as 'active', so we simulate going to background first
    appStateListeners[0]('background');

    // Clear previous calls
    MediaLibrary.getPermissionsAsync.mockClear();
    capturedSetState.mockClear();

    // Now simulate coming back to active
    appStateListeners[0]('active');

    await new Promise((r) => setTimeout(r, 10));

    expect(MediaLibrary.getPermissionsAsync).toHaveBeenCalled();
    expect(capturedSetState).toHaveBeenCalledWith('blocked');
  });

  it('does not re-check when transitioning between non-foreground states', async () => {
    const MediaLibrary = require('expo-media-library');
    MediaLibrary.getPermissionsAsync.mockResolvedValue({
      status: 'granted',
      canAskAgain: true,
      granted: true,
      expires: 'never',
      accessPrivileges: 'all',
    });

    const { usePermissionMonitor } = require('../../hooks/usePermissionMonitor');
    usePermissionMonitor();

    // Execute the effect
    if (capturedEffectCallbacks.length > 0) {
      capturedEffectCallbacks[0]();
    }

    // Clear calls from initial check
    MediaLibrary.getPermissionsAsync.mockClear();

    // Simulate active → inactive (not a resume)
    appStateListeners[0]('inactive');

    await new Promise((r) => setTimeout(r, 10));

    // Should NOT have re-checked since we went from active → inactive
    expect(MediaLibrary.getPermissionsAsync).not.toHaveBeenCalled();
  });

  it('returns a recheckPermission function', () => {
    const { usePermissionMonitor } = require('../../hooks/usePermissionMonitor');
    const result = usePermissionMonitor();
    expect(typeof result.recheckPermission).toBe('function');
  });
});
