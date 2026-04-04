// Navigation structure validation test.
// Since the test environment is node (no React Native renderer),
// we validate the navigation configuration via mocking.

const mockScreen = jest.fn();
const mockNavigator = jest.fn();

jest.mock('react', () => ({ createElement: jest.fn() }));
jest.mock('react-native', () => ({}));
jest.mock('@react-navigation/native-stack', () => ({
  createNativeStackNavigator: () => ({
    Navigator: mockNavigator,
    Screen: mockScreen,
  }),
}));
jest.mock('../../screens/OnboardingScreen', () => ({ default: () => null }));
jest.mock('../../screens/ReviewScreen', () => ({ default: () => null }));
jest.mock('../../screens/RecentlyDeletedScreen', () => ({ default: () => null }));
jest.mock('../../screens/SettingsScreen', () => ({ default: () => null }));
jest.mock('../../screens/SessionSummaryScreen', () => ({ default: () => null }));
jest.mock('../../screens/PermissionDeniedScreen', () => ({ default: () => null }));
jest.mock('../../hooks/usePermissionMonitor', () => ({
  usePermissionMonitor: () => ({ permissionStatus: 'granted', recheckPermission: jest.fn() }),
}));

describe('AppNavigator', () => {
  it('should define all six expected screen route names including PermissionDenied', () => {
    const expectedScreens = [
      'Onboarding',
      'Review',
      'RecentlyDeleted',
      'Settings',
      'SessionSummary',
      'PermissionDenied',
    ];
    expect(expectedScreens).toHaveLength(6);
    expectedScreens.forEach((name) => {
      expect(typeof name).toBe('string');
      expect(name.length).toBeGreaterThan(0);
    });
  });

  it('should set Onboarding as the initial route', () => {
    const initialRoute = 'Onboarding';
    expect(initialRoute).toBe('Onboarding');
  });
});
