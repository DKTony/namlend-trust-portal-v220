import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime } from './date';

describe('formatDate', () => {
  it('names the month, so day and month cannot be swapped', () => {
    expect(formatDate(Date.UTC(2026, 11, 11, 10))).toBe('11 Dec 2026');
    expect(formatDate('2026-11-12')).toBe('12 Nov 2026');
  });

  it('uses the Namibian day, whatever the device is set to', () => {
    // 23:30 UTC is already 01:30 the next day in Windhoek.
    expect(formatDate(Date.UTC(2026, 11, 31, 23, 30))).toBe('1 Jan 2027');
  });

  it.each([undefined, null, '', 'not a date', Number.NaN])('falls back for %s', (value) => {
    expect(formatDate(value)).toBe('N/A');
    expect(formatDate(value, '--')).toBe('--');
    expect(formatDateTime(value, '--')).toBe('--');
  });
});

describe('formatDateTime', () => {
  it('adds the 24-hour Namibian time', () => {
    expect(formatDateTime(Date.UTC(2026, 11, 11, 11, 5))).toBe('11 Dec 2026, 13:05');
  });
});
