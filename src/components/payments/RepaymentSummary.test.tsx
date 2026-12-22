import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RepaymentSummary } from './RepaymentSummary';

const scheduleQuery = vi.fn();
vi.mock('convex/react', () => ({
  useQuery: (...args: unknown[]) => scheduleQuery(...args),
}));

const loanId = 'loan-2';
const instalment = {
  loanId,
  status: 'scheduled',
  dueDate: Date.UTC(2026, 11, 9, 23),
  totalDue: 1733.77,
};
const quote = { outstandingBalance: 5000, payoffQuote: 5065.22 };

describe('RepaymentSummary', () => {
  it('uses the first open instalment for this loan and passes the exact quote to Pay full', () => {
    const select = vi.fn();
    const earlier = { ...instalment, dueDate: Date.UTC(2026, 10, 1) };
    scheduleQuery.mockReturnValue([
      { ...earlier, loanId: 'loan-1' },
      { ...earlier, status: 'paid' },
      { ...earlier, status: 'waived' },
      { ...earlier, paidAmount: earlier.totalDue },
      { ...instalment, dueDate: Date.UTC(2027, 0, 1) },
      { ...instalment, status: 'partially_paid', paidAmount: 500 },
    ]);
    render(
      <RepaymentSummary loanId={loanId} principal={5000} quote={quote} onSelectPayoff={select} />
    );

    expect(scheduleQuery).toHaveBeenCalledWith(expect.anything(), { loanId });
    expect(screen.getByTestId('repayment-next-due')).toHaveTextContent('10 Dec 2026');
    expect(screen.getByTestId('instalment-remaining')).toHaveTextContent(/N\$\s*1,233\.77/);
    expect(screen.getByTestId('repayment-principal')).toHaveTextContent(/N\$\s*5,000\.00/);
    fireEvent.click(screen.getByRole('button', { name: /Pay full N\$\s*5,065\.22/ }));
    expect(select).toHaveBeenCalledWith('5065.22');
  });

  it('shows distinct loading and missing states without offering principal as a payoff', () => {
    const props = { loanId, principal: 5000, onSelectPayoff: vi.fn() };
    scheduleQuery.mockReturnValue(undefined);
    const { rerender } = render(<RepaymentSummary {...props} quote={undefined} />);
    expect(screen.getByTestId('repayment-next-due')).toHaveTextContent('Loading');
    expect(screen.getByTestId('repayment-payoff')).toHaveTextContent('Loading');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    scheduleQuery.mockReturnValue([]);
    rerender(<RepaymentSummary {...props} quote={null} />);
    expect(screen.getByText('Due date unavailable')).toBeVisible();
    expect(screen.getByTestId('repayment-payoff')).toHaveTextContent('Unavailable');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    scheduleQuery.mockReturnValue([{ ...instalment, dueDate: 0 }]);
    rerender(<RepaymentSummary {...props} quote={quote} />);
    expect(screen.getByText('Due date unavailable')).toBeVisible();
    expect(screen.getByRole('button', { name: /Pay full/ })).toBeVisible();
  });
});
