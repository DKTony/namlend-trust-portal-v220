import { api } from '@/integrations/convex/api';
import { useQuery } from 'convex/react';

interface FinancialMetrics {
  /** Undefined until getClientMetrics resolves (shown as loading, never as 0). */
  totalClients: number | undefined;
  totalDisbursed: number;
  totalRepayments: number;
  /** Undefined until getRiskMetrics resolves. */
  overduePayments: number | undefined;
  totalLoans: number;
  pendingAmount: number;
  rejectedAmount: number;
}

interface RevenueData {
  month: string;
  revenue: number;
  disbursed: number;
  repayments: number;
}

export const useFinancialMetrics = () => {
  const portfolio = useQuery(api.analytics.getPortfolioSummary, {});
  const risk = useQuery(api.analytics.getRiskMetrics);
  const trends = useQuery(api.analytics.getMonthlyTrends, { months: 6 });
  const clientMetrics = useQuery(api.analytics.getClientMetrics);

  const loading = portfolio === undefined;
  const error: string | null = null;

  const metrics: FinancialMetrics | null = portfolio
    ? {
        totalClients: clientMetrics?.totalClients,
        totalDisbursed: portfolio.portfolio?.totalDisbursed ?? 0,
        totalRepayments: portfolio.portfolio?.totalRepaid ?? 0,
        overduePayments: risk?.overdueAmount,
        totalLoans: portfolio.loans?.total ?? 0,
        pendingAmount: 0, // not directly tracked
        rejectedAmount: 0,
      }
    : null;

  const revenueData: RevenueData[] = (trends ?? []).map((t) => ({
    month: t.month,
    revenue: t.collectionsAmount,
    disbursed: t.disbursedAmount,
    repayments: t.collectionsAmount,
  }));

  const refetch = () => {
    // Convex queries are reactive — no manual refetch needed
  };

  return {
    metrics,
    revenueData,
    loading,
    /** The monthly series has its own query; until it resolves, the table shows loading, not "no activity". */
    trendsLoading: trends === undefined,
    error,
    refetch,
  };
};
