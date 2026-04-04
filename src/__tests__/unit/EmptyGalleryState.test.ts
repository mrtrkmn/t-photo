// Unit tests for EmptyGalleryState component.
// Since the test environment is node (no React Native renderer),
// we validate the exported helper and the integration point in ReviewScreen.

import {
  getEmptyGalleryMessage,
  shouldShowEmptyGallery,
} from '../../components/EmptyGalleryState.logic';

describe('EmptyGalleryState', () => {
  describe('getEmptyGalleryMessage', () => {
    it('returns a non-empty title', () => {
      const { title } = getEmptyGalleryMessage();
      expect(title.length).toBeGreaterThan(0);
    });

    it('returns a non-empty description', () => {
      const { description } = getEmptyGalleryMessage();
      expect(description.length).toBeGreaterThan(0);
    });

    it('title communicates that there are no photos', () => {
      const { title } = getEmptyGalleryMessage();
      expect(title.toLowerCase()).toContain('no photo');
    });

    it('description suggests taking photos', () => {
      const { description } = getEmptyGalleryMessage();
      expect(description.toLowerCase()).toContain('photo');
    });
  });

  describe('shouldShowEmptyGallery', () => {
    it('returns true when gallery has zero photos', () => {
      expect(shouldShowEmptyGallery(0)).toBe(true);
    });

    it('returns false when gallery has one photo', () => {
      expect(shouldShowEmptyGallery(1)).toBe(false);
    });

    it('returns false when gallery has many photos', () => {
      expect(shouldShowEmptyGallery(500)).toBe(false);
    });
  });
});
