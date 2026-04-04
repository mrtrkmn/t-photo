# Photo Swipe Reviewer

A cross-platform mobile app for reviewing your photo gallery using a Tinder-style swipe interface. Swipe left to trash, swipe right to keep (with an AI-generated summary). All processing happens on-device for privacy.

Built with React Native (Expo), TypeScript, and SQLite.

## Features

- **Swipe to decide** — left to trash, right to keep
- **AI summaries** — on-device ML Kit generates short descriptions of kept photos
- **Recently Deleted** — 30-day trash with restore and permanent delete
- **Session persistence** — resume where you left off after closing the app
- **Undo** — reverse your last swipe
- **Progress tracking** — see how many photos you've reviewed
- **Settings** — configurable trash retention, sort order, summary display duration
- **Privacy-first** — all analysis runs locally, nothing leaves your device

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | React Native + Expo |
| Language | TypeScript |
| State | Zustand |
| Database | SQLite (expo-sqlite) |
| Gestures | react-native-gesture-handler + react-native-reanimated |
| ML | Google ML Kit (label detection, face detection) |
| Navigation | React Navigation |
| Testing | Jest, fast-check (property-based testing) |

## Getting Started

### Prerequisites

- Node.js 20+
- [Expo CLI](https://docs.expo.dev/get-started/installation/) (`npx expo` works out of the box)
- For iOS: macOS with Xcode installed (simulator or physical device via [Expo Go](https://apps.apple.com/app/expo-go/id982107779))
- For Android: Android Studio with an emulator, or a physical device with [Expo Go](https://play.google.com/store/apps/details?id=host.exp.exponent)

### Install

```bash
git clone https://github.com/mrtrkmn/t-photo.git
cd t-photo
npm install --legacy-peer-deps
```

### Run on a Physical Device (Easiest)

1. Install **Expo Go** on your phone ([iOS](https://apps.apple.com/app/expo-go/id982107779) / [Android](https://play.google.com/store/apps/details?id=host.exp.exponent))
2. Start the dev server:
   ```bash
   npx expo start
   ```
3. Scan the QR code shown in the terminal with your phone's camera (iOS) or the Expo Go app (Android)

### Run on iOS Simulator (macOS only)

Requires Xcode installed with iOS simulators.

```bash
npx expo start --ios
```

This launches the Expo dev server and opens the app in the iOS Simulator automatically.

### Run on Android Emulator

Requires Android Studio with at least one AVD (Android Virtual Device) configured.

```bash
npx expo start --android
```

This launches the Expo dev server and opens the app in the running Android emulator.

### Build a Standalone App

To create an installable `.apk` (Android) or `.ipa` (iOS) that doesn't need Expo Go:

```bash
# Install EAS CLI
npm install -g eas-cli

# Configure (first time only)
eas build:configure

# Build for Android (produces .apk)
eas build --platform android --profile preview

# Build for iOS (requires Apple Developer account)
eas build --platform ios --profile preview
```

See the [Expo EAS Build docs](https://docs.expo.dev/build/introduction/) for more details.

## Running Tests

```bash
# All tests
npm test

# Unit tests only
npx jest --testPathPatterns="__tests__/unit"

# Property-based tests only
npx jest --testPathPatterns="__tests__/property"

# With coverage
npx jest --coverage
```

## Project Structure

```
src/
├── components/       # PhotoCard, SwipeableCard, ProgressBar, UndoButton, SummaryToast
├── screens/          # Review, RecentlyDeleted, Settings, SessionSummary, Onboarding
├── services/         # ActionHandler, GalleryLoader, ImageCache, TrashManager, etc.
├── persistence/      # SQLite repositories (Session, Swipe, Summary, Settings)
├── ml/               # MLKitBridge, SummaryBuilder
├── store/            # Zustand store (useReviewStore)
├── hooks/            # usePermissionMonitor
├── navigation/       # AppNavigator
├── types/            # TypeScript interfaces
└── __tests__/
    ├── unit/         # Unit and integration tests
    └── property/     # Property-based tests (Properties 1-20)
```

## Testing Strategy

The project uses two complementary testing approaches:

- **Unit tests** — cover individual services, repositories, components, edge cases, and error handling
- **Property-based tests** — use fast-check to validate 20 correctness properties across randomly generated inputs (100+ iterations each), covering swipe logic, persistence round-trips, cache invariants, summary generation, session management, and settings validation

## License

Private project.
