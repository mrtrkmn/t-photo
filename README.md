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

```bash
# Install dependencies
npm install --legacy-peer-deps

# Start the Expo dev server
npm start

# Run on iOS / Android
npm run ios
npm run android
```

## Running Tests

```bash
# All tests
npm test

# Unit tests only
npx jest --testPathPattern="__tests__/unit"

# Property-based tests only
npx jest --testPathPattern="__tests__/property"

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
