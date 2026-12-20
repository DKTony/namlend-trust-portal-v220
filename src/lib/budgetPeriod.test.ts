import { describe, expect, it } from 'vitest';
import { spendingPeriod } from './budgetPeriod';

describe('spendingPeriod', () => {
  it('spans the earliest to the latest money-out date', () => {
    expect(
      spendingPeriod([
        { date: '2026-11-03', type: 'out' },
        { date: '2026-07-14', type: 'out' },
        { date: '2026-12-01', type: 'in' },
        { date: '2026-09-30', type: 'out' },
      ])
    ).toEqual({ from: '14 Jul 2026', to: '3 Nov 2026' });
  });

  it('ignores dates it cannot read and returns null when nothing is left', () => {
    expect(spendingPeriod([{ date: 'yesterday', type: 'out' }])).toBeNull();
    expect(spendingPeriod([])).toBeNull();
    expect(
      spendingPeriod([
        { date: 'n/a', type: 'out' },
        { date: '2026-08-01', type: 'out' },
      ])
    ).toEqual({ from: '1 Aug 2026', to: '1 Aug 2026' });
  });
});
