import { ONBOARDING_PAGES } from '../../screens/OnboardingScreen.data';

describe('OnboardingScreen', () => {
  describe('ONBOARDING_PAGES data', () => {
    it('should have exactly 3 pages', () => {
      expect(ONBOARDING_PAGES).toHaveLength(3);
    });

    it('should have welcome as the first page', () => {
      expect(ONBOARDING_PAGES[0].id).toBe('welcome');
      expect(ONBOARDING_PAGES[0].title).toContain('Welcome');
    });

    it('should have swipe mechanics as the second page', () => {
      expect(ONBOARDING_PAGES[1].id).toBe('swipe-mechanics');
      expect(ONBOARDING_PAGES[1].description).toContain('Swipe left');
      expect(ONBOARDING_PAGES[1].description).toContain('Swipe right');
    });

    it('should have privacy notice as the third page', () => {
      expect(ONBOARDING_PAGES[2].id).toBe('privacy');
      expect(ONBOARDING_PAGES[2].description).toContain('on your device');
      expect(ONBOARDING_PAGES[2].description).toContain('never uploaded');
    });

    it('each page should have required fields', () => {
      ONBOARDING_PAGES.forEach((page) => {
        expect(page.id).toBeTruthy();
        expect(page.title).toBeTruthy();
        expect(page.description).toBeTruthy();
        expect(page.emoji).toBeTruthy();
      });
    });

    it('should explain swipe-left as trash and swipe-right as keep', () => {
      const mechanicsPage = ONBOARDING_PAGES[1];
      expect(mechanicsPage.description).toMatch(/swipe left/i);
      expect(mechanicsPage.description).toMatch(/trash/i);
      expect(mechanicsPage.description).toMatch(/swipe right/i);
      expect(mechanicsPage.description).toMatch(/keep/i);
    });

    it('privacy page should state on-device processing', () => {
      const privacyPage = ONBOARDING_PAGES[2];
      expect(privacyPage.description).toMatch(/on your device/i);
    });
  });
});
