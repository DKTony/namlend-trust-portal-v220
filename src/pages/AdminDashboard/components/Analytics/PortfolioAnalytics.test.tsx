import { render, screen, within } from '@testing-library/react';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PortfolioAnalytics from './PortfolioAnalytics';

let risk: unknown;
let clients: { totalClients: number } | undefined;
vi.mock('convex/react', () => ({
  useQuery: (query: FunctionReference<'query'>) => {
    switch (getFunctionName(query)) {
      case 'analytics:getPortfolioSummary':
        return {
          loans: { total: 4, active: 2, pending: 1, approved: 0, rejected: 1, completed: 0 },
          portfolio: {
            totalOutstanding: 102880,
            totalDisbursed: 120000,
            totalRepaid: 17120,
            averageLoanSize: 51440,
          },
        };
      case 'analytics:getClientMetrics':
        return clients;
      case 'analytics:getRiskMetrics':
        return risk;
    }
  },
}));

const region = (name: string) => screen.getByRole('group', { name });

beforeEach(() => {
  clients = { totalClients: 3 };
  // The backend reports the ratio as a fraction of outstanding principal.
  risk = { nplRatio: 0.12, overdueAmount: 12345.6 };
});

describe('PortfolioAnalytics metrics', () => {
  it('labels the returned client count and outstanding balance without inventing a zero', () => {
    clients = undefined;
    const { rerender } = render(<PortfolioAnalytics />);
    const count = region('Total Clients');
    expect(count).toHaveAttribute('aria-busy', 'true');
    expect(count).toHaveTextContent('Loading…');
    clients = { totalClients: 3 };
    rerender(<PortfolioAnalytics />);
    expect(count).toHaveAttribute('aria-busy', 'false');
    expect(count).toHaveTextContent('3');
    expect(screen.getByText('Average outstanding balance')).toBeVisible();
    expect(screen.getByText('Across active, funded and disbursed loans')).toBeVisible();
    clients = { totalClients: 0 };
    rerender(<PortfolioAnalytics />);
    expect(within(count).getByText('0')).toBeVisible();
  });

  it('shows the overdue ratio once, as a percentage', () => {
    render(<PortfolioAnalytics />);
    const ratio = region('Overdue ratio');
    expect(within(ratio).getByText('12.0%')).toBeInTheDocument();
    expect(within(ratio).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '12');
    expect(screen.getByText('High risk')).toBeInTheDocument();
  });

  it('says a metric is unavailable instead of reporting zero', () => {
    render(<PortfolioAnalytics />);
    for (const name of ['Repayment rate', 'Average interest rate', 'Average term']) {
      expect(within(region(name)).getByText('Unavailable')).toBeInTheDocument();
    }
    expect(screen.queryByText('0.0%')).not.toBeInTheDocument();
    expect(screen.queryByText('0 months')).not.toBeInTheDocument();
  });

  it('marks the risk figures as loading until the risk query resolves', () => {
    risk = undefined;
    render(<PortfolioAnalytics />);
    const ratio = region('Overdue ratio');
    expect(ratio).toHaveAttribute('aria-busy', 'true');
    expect(within(ratio).queryByText('0.0%')).not.toBeInTheDocument();
    expect(screen.queryByText(/healthy/i)).not.toBeInTheDocument();
  });
});
