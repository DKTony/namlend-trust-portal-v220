/**
 * Repayment progress for a loan, as a whole percentage from 0 to 100.
 *
 * Compares what has been paid with what is repayable in total. Both of those include
 * interest. `outstandingBalance` is NOT used: it tracks principal only (it starts at
 * the principal and falls by the principal part of each repayment), so measuring it
 * against the interest-inclusive total would show progress on a loan with no
 * payments. This is the same measure the loan details page uses.
 */
export function repaymentProgressPercent(loan: {
  status: string;
  principal: number;
  totalPaid?: number;
  totalRepayment?: number;
}): number {
  if (loan.status === 'paid_off') return 100;
  const repayable = loan.totalRepayment ?? loan.principal;
  if (!(repayable > 0)) return 0;
  const percent = Math.round(((loan.totalPaid ?? 0) / repayable) * 100);
  return Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
}
