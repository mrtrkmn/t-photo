/**
 * Pure logic for the PhotoCard component.
 * Handles date formatting for the overlay label.
 */

/**
 * Formats a Date into a human-readable string for the photo card overlay.
 * Returns null if the date is null/undefined.
 *
 * Examples:
 *   new Date('2024-03-05T14:30:00') → "Mar 5, 2024"
 *   null → null
 */
export function formatDateLabel(date: Date | null): string | null {
  if (!date) {
    return null;
  }

  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];

  const month = months[date.getMonth()];
  const day = date.getDate();
  const year = date.getFullYear();

  return `${month} ${day}, ${year}`;
}
