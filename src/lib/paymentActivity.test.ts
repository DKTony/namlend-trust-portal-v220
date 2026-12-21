import { describe, expect, it } from 'vitest';
import { monthlyPaidActivity } from './paymentActivity';

const now = new Date(2026, 11, 18); // 18 Dec 2026
const at = (y: number, m: number, d = 10) => new Date(y, m, d).getTime();

describe('monthlyPaidActivity', () => {
  it('has six buckets for the last six months, ending this month', () => {
    const buckets = monthlyPaidActivity([], '6months', now);
    expect(buckets.map((b) => b.label)).toEqual(['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
    expect(buckets[0].fullLabel).toBe('July 2026');
  });

  it('counts only completed payments', () => {
    const buckets = monthlyPaidActivity(
      [
        { status: 'completed', amount: 1000, paymentDate: at(2026, 11) },
        { status: 'pending', amount: 1733.77, createdAt: at(2026, 11) },
        { status: 'processing', amount: 50, createdAt: at(2026, 11) },
        { status: 'failed', amount: 900, paymentDate: at(2026, 10) },
        { status: 'reversed', amount: 800, paymentDate: at(2026, 10) },
      ],
      '6months',
      now
    );
    expect(buckets.at(-1)?.amount).toBe(1000);
    expect(buckets.at(-2)?.amount).toBe(0);
  });

  it('dates a payment by when it was made, then paid, then recorded', () => {
    const buckets = monthlyPaidActivity(
      [
        { status: 'completed', amount: 10, paymentDate: at(2026, 8), createdAt: at(2026, 9) },
        { status: 'completed', amount: 20, createdAt: at(2026, 9) },
        { status: 'completed', amount: 30, paidAt: at(2026, 7), createdAt: at(2026, 9) },
      ],
      '6months',
      now
    );
    expect(buckets.find((b) => b.label === 'Sep')?.amount).toBe(10);
    expect(buckets.find((b) => b.label === 'Oct')?.amount).toBe(20);
    expect(buckets.find((b) => b.label === 'Aug')?.amount).toBe(30);
  });

  it('crosses a year boundary and leaves older payments out', () => {
    const feb = new Date(2027, 1, 3);
    const buckets = monthlyPaidActivity(
      [
        { status: 'completed', amount: 5, paymentDate: at(2026, 8) },
        { status: 'completed', amount: 7, paymentDate: at(2026, 9) },
      ],
      '6months',
      feb
    );
    expect(buckets.map((b) => b.fullLabel)).toEqual([
      'September 2026',
      'October 2026',
      'November 2026',
      'December 2026',
      'January 2027',
      'February 2027',
    ]);
    expect(buckets.reduce((s, b) => s + b.amount, 0)).toBe(12);
  });

  it('covers January to this month for this year', () => {
    expect(monthlyPaidActivity([], 'year', now)).toHaveLength(12);
    expect(monthlyPaidActivity([], 'year', new Date(2027, 2, 1)).map((b) => b.label)).toEqual([
      'Jan',
      'Feb',
      'Mar',
    ]);
  });

  it('adds cents without floating-point drift', () => {
    const buckets = monthlyPaidActivity(
      [0.1, 0.2, 0.7].map((amount) => ({ status: 'completed', amount, paymentDate: at(2026, 11) })),
      '6months',
      now
    );
    expect(buckets.at(-1)?.amount).toBe(1);
  });
});
