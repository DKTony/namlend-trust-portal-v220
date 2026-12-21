import { useEntitlements } from '@/hooks/useEntitlements';
import { api } from '@/integrations/convex/api';
import { useQuery } from 'convex/react';

interface FinancialMetrics {
  /** Undefined until getClientMetrics resolves (shown as loading, never as 0). */
  totalClients: number | undefined;
  totalDisbursed: number;
  totalRepayments: number;
  /** Undefined until getRiskMetrics resolves. */
  overduePayments: number | undefined;
}

interface RevenueData {
  month: string;
  revenue: number;
  disbursed: number;
  repayments: number;
}

export const useFinancialMetrics = () => {
  // hasFeature is permissive during loading. Wait before subscribing to restricted queries.
  const { hasFeature, isLoading } = useEntitlements();
  const advancedAnalyticsEnabled = !isLoading && hasFeature('advancedAnalytics');
  const portfolio = useQuery(api.analytics.getPortfolioSummary, {});
  const risk = useQuery(api.analytics.getRiskMetrics, advancedAnalyticsEnabled ? {} : 'skip');
  const trends = useQuery(
    api.analytics.getMonthlyTrends,
    advancedAnalyticsEnabled ? { months: 6 } : 'skip'
  );
  const clientMetrics = useQuery(api.analytics.getClientMetrics);

  const loading = portfolio === undefined;
  const error: string | null = null;

  const metrics: FinancialMetrics | null = portfolio
    ? {
        totalClients: clientMetrics?.totalClients,
        totalDisbursed: portfolio.portfolio?.totalDisbursed,
        totalRepayments: portfolio.portfolio?.totalRepaid,
        overduePayments: risk?.overdueAmount,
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
    trendsLoading: advancedAnalyticsEnabled && trends === undefined,
    advancedAnalyticsEnabled,
    error,
    refetch,
  };
};
