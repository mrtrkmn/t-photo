/**
 * Pure logic for the EmptyGalleryState component.
 * Separated from the React component so it can be tested in a node environment.
 *
 * Requirement 2.6: If the device gallery contains zero photos, display an
 * empty state message indicating no photos are available for review.
 */

/** Returns the empty gallery message content. */
export function getEmptyGalleryMessage(): {
  title: string;
  description: string;
} {
  return {
    title: 'No Photos to Review',
    description:
      'Your photo library is empty. Take some photos and come back to start reviewing!',
  };
}

/** Determines whether the empty gallery state should be shown. */
export function shouldShowEmptyGallery(totalPhotos: number): boolean {
  return totalPhotos === 0;
}
