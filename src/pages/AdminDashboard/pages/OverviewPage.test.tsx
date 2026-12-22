import { render, screen } from '@testing-library/react';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { expect, it, vi } from 'vitest';
import OverviewPage from './OverviewPage';

let features: string[] | undefined;
let enforcement: boolean | undefined = true;
const advancedQueries = vi.fn();

vi.mock('convex/react', () => ({
  useConvexAuth: () => ({ isAuthenticated: true }),
  useQuery: (query: FunctionReference<'query'>, args: unknown) => {
    if (args === 'skip') return;
    const name = getFunctionName(query);
    switch (name) {
      case 'platform/entitlements:resolveMyEntitlements':
        return features;
      case 'platform/entitlements:isEntitlementEnforcementOn':
        return enforcement;
      case 'analytics:getPortfolioSummary':
        return { portfolio: { totalDisbursed: 7500, totalRepaid: 200 } };
      case 'analytics:getClientMetrics':
        return { totalClients: 17 };
      case 'analytics:getRiskMetrics':
      case 'analytics:getMonthlyTrends':
        advancedQueries(name, args);
        return name === 'analytics:getRiskMetrics' ? { overdueAmount: 25 } : [];
    }
  },
}));

it('keeps staff totals available and subscribes to advanced data only while entitled', () => {
  const { rerender } = render(<OverviewPage />);
  expect(advancedQueries).not.toHaveBeenCalled();

  features = [];
  enforcement = undefined;
  rerender(<OverviewPage />);
  expect(advancedQueries).not.toHaveBeenCalled();

  enforcement = true;
  rerender(<OverviewPage />);
  expect(advancedQueries).not.toHaveBeenCalled();
  expect(screen.getByRole('group', { name: 'Total Clients' })).toHaveTextContent('17');
  expect(screen.getByRole('group', { name: 'Total Disbursed' })).toHaveTextContent('7,500.00');
  expect(screen.queryByText('Overdue Payments')).not.toBeInTheDocument();
  expect(screen.queryByText('Disbursements and repayments')).not.toBeInTheDocument();

  features = ['advancedAnalytics'];
  rerender(<OverviewPage />);
  expect(advancedQueries).toHaveBeenCalledWith('analytics:getRiskMetrics', {});
  expect(advancedQueries).toHaveBeenCalledWith('analytics:getMonthlyTrends', { months: 6 });
  expect(screen.getByRole('group', { name: 'Overdue Payments' })).toHaveTextContent('25.00');
  expect(screen.getByText('Disbursements and repayments')).toBeVisible();

  features = [];
  advancedQueries.mockClear();
  rerender(<OverviewPage />);
  expect(advancedQueries).not.toHaveBeenCalled();
  expect(screen.queryByText('Overdue Payments')).not.toBeInTheDocument();
  expect(screen.queryByText('Disbursements and repayments')).not.toBeInTheDocument();

  enforcement = false;
  rerender(<OverviewPage />);
  expect(advancedQueries).toHaveBeenCalledWith('analytics:getRiskMetrics', {});
  expect(advancedQueries).toHaveBeenCalledWith('analytics:getMonthlyTrends', { months: 6 });
});
