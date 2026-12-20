import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import FinancialSummaryCards from './FinancialSummaryCards';

const base = {
  totalClients: 3,
  totalDisbursed: 120000,
  totalRepayments: 17120,
  overduePayments: 12345.6,
  totalLoans: 4,
  pendingAmount: 0,
  rejectedAmount: 0,
};

const card = (title: string) => screen.getByRole('group', { name: title });

describe('FinancialSummaryCards', () => {
  it('formats overdue money in Namibian dollars', () => {
    render(<FinancialSummaryCards metrics={base} />);
    expect(within(card('Overdue Payments')).getByText(/^N\$\s?12,345\.60$/)).toBeInTheDocument();
  });

  it('shows a card as loading, not zero, while its own figure is unknown', () => {
    render(
      <FinancialSummaryCards
        metrics={{ ...base, totalClients: undefined, overduePayments: undefined }}
      />
    );
    expect(card('Total Clients')).toHaveAttribute('aria-busy', 'true');
    expect(within(card('Total Clients')).queryByText('0')).not.toBeInTheDocument();
    expect(card('Overdue Payments')).toHaveAttribute('aria-busy', 'true');
    expect(within(card('Total Disbursed')).getByText(/120,000\.00/)).toBeInTheDocument();
  });
});
