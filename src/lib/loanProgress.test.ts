import { describe, expect, it } from 'vitest';
import { repaymentProgressPercent } from './loanProgress';

const loan = { status: 'active', principal: 8000, totalRepayment: 9078 };

describe('repaymentProgressPercent', () => {
  it('shows no progress on a newly funded loan', () => {
    // outstandingBalance would still equal the principal here; it must not count.
    expect(repaymentProgressPercent({ ...loan, totalPaid: 0 })).toBe(0);
  });

  it('measures what was paid against the interest-inclusive total', () => {
    expect(repaymentProgressPercent({ ...loan, totalPaid: 3026 })).toBe(33);
  });

  it('is complete once paid off, and never leaves 0–100', () => {
    expect(repaymentProgressPercent({ ...loan, status: 'paid_off', totalPaid: 0 })).toBe(100);
    expect(repaymentProgressPercent({ ...loan, totalPaid: 9500 })).toBe(100);
    expect(repaymentProgressPercent({ ...loan, totalPaid: -5 })).toBe(0);
  });

  it('falls back to the principal when the total repayable is unknown', () => {
    expect(repaymentProgressPercent({ status: 'active', principal: 1000, totalPaid: 250 })).toBe(
      25
    );
    expect(repaymentProgressPercent({ status: 'active', principal: 0, totalPaid: 10 })).toBe(0);
  });
});
