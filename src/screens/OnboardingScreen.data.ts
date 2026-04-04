export interface OnboardingPage {
  id: string;
  title: string;
  description: string;
  emoji: string;
}

export const ONBOARDING_PAGES: OnboardingPage[] = [
  {
    id: 'welcome',
    title: 'Welcome to Photo Swipe',
    description:
      'Review your photo gallery one image at a time. Quickly decide which photos to keep and which to clean up.',
    emoji: '📸',
  },
  {
    id: 'swipe-mechanics',
    title: 'Swipe to Decide',
    description:
      'Swipe left to trash a photo. Swipe right to keep it and get a short AI summary. It\u0027s that simple!',
    emoji: '👆',
  },
  {
    id: 'privacy',
    title: 'Your Privacy Matters',
    description:
      'All photo processing happens entirely on your device. Your photos are never uploaded or shared with any server.',
    emoji: '🔒',
  },
];
