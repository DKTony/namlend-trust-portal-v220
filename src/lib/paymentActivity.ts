/**
 * Monthly totals of money a borrower has actually paid, for the dashboard activity chart.
 *
 * Only `completed` payments count: a pending instruction is not yet paid, and failed,
 * reversed or refunded payments were never kept. A payment is dated by `paymentDate`,
 * then `paidAt`, then `createdAt`. Amounts are summed in cents to avoid floating-point drift.
 */
export interface PaymentLike {
  status: string;
  amount?: number;
  paymentDate?: number;
  paidAt?: number;
  createdAt?: number;
}

export interface ActivityBucket {
  year: number;
  /** 0-based month. */
  month: number;
  /** Short month name for the axis, e.g. "Dec". */
  label: string;
  /** Month and year for the accessible table, e.g. "December 2026". */
  fullLabel: string;
  amount: number;
}

export type ActivityPeriod = '6months' | 'year';

export function monthlyPaidActivity(
  payments: readonly PaymentLike[],
  period: ActivityPeriod,
  now: Date = new Date()
): ActivityBucket[] {
  const count = period === 'year' ? now.getMonth() + 1 : 6;
  const first =
    period === 'year'
      ? new Date(now.getFullYear(), 0, 1)
      : new Date(now.getFullYear(), now.getMonth() - (count - 1), 1);
  const cents = new Array<number>(count).fill(0);
  const months = Array.from(
    { length: count },
    (_, i) => new Date(first.getFullYear(), first.getMonth() + i, 1)
  );

  for (const p of payments) {
    if (p.status !== 'completed') continue;
    const ts = p.paymentDate ?? p.paidAt ?? p.createdAt;
    if (ts === undefined) continue;
    const d = new Date(ts);
    const i = (d.getFullYear() - first.getFullYear()) * 12 + d.getMonth() - first.getMonth();
    if (i >= 0 && i < count) cents[i] += Math.round((p.amount ?? 0) * 100);
  }

  return months.map((d, i) => ({
    year: d.getFullYear(),
    month: d.getMonth(),
    label: d.toLocaleDateString('en-US', { month: 'short' }),
    fullLabel: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    amount: cents[i] / 100,
  }));
}
