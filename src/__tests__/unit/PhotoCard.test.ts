import { formatDateLabel } from '../../components/PhotoCard.logic';

describe('PhotoCard.logic - formatDateLabel', () => {
  it('returns null for null date', () => {
    expect(formatDateLabel(null)).toBeNull();
  });

  it('formats a date correctly', () => {
    const date = new Date(2024, 2, 5); // March 5, 2024
    expect(formatDateLabel(date)).toBe('Mar 5, 2024');
  });

  it('formats January 1st correctly', () => {
    const date = new Date(2023, 0, 1); // Jan 1, 2023
    expect(formatDateLabel(date)).toBe('Jan 1, 2023');
  });

  it('formats December 31st correctly', () => {
    const date = new Date(2024, 11, 31); // Dec 31, 2024
    expect(formatDateLabel(date)).toBe('Dec 31, 2024');
  });

  it('handles single-digit days without padding', () => {
    const date = new Date(2024, 5, 3); // Jun 3, 2024
    expect(formatDateLabel(date)).toBe('Jun 3, 2024');
  });

  it('handles double-digit days', () => {
    const date = new Date(2024, 7, 25); // Aug 25, 2024
    expect(formatDateLabel(date)).toBe('Aug 25, 2024');
  });

  it('formats all 12 months correctly', () => {
    const expected = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    for (let m = 0; m < 12; m++) {
      const result = formatDateLabel(new Date(2024, m, 15));
      expect(result).toBe(`${expected[m]} 15, 2024`);
    }
  });

  it('returns a string in "Mon D, YYYY" format', () => {
    const result = formatDateLabel(new Date(2020, 0, 1));
    expect(result).toMatch(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/);
  });
});
