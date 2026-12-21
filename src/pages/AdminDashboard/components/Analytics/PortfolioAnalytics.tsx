import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { api } from '@/integrations/convex/api';
import { humaniseStatus } from '@/lib/statusPresentation';
import { cn } from '@/lib/utils';
import { formatNAD } from '@/utils/currency';
import { useQuery as useConvexQuery } from 'convex/react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle,
  Clock,
  DollarSign,
  Loader2,
  Percent,
  PieChart,
  Target,
  Users,
} from 'lucide-react';
import React, { useMemo } from 'react';

interface PortfolioAnalyticsProps {
  dateRange?: string;
}

interface PortfolioMetrics {
  totalDisbursed: number;
  totalOutstanding: number;
  totalRepaid: number;
  averageLoanAmount: number;
  averageInterestRate?: number;
  averageTerm?: number;
  byStatus: Record<string, number>;
  byPurpose: Record<string, number>;
  clientCount?: number;
  repaymentRate?: number;
  overdueRatioPercent?: number;
}

interface RawPortfolioSummary {
  averageInterestRate?: number;
  averageTerm?: number;
  byPurpose?: Record<string, number>;
  byStatus?: Record<string, number>;
  loans?: {
    active?: number;
    approved?: number;
    completed?: number;
    pending?: number;
    rejected?: number;
    total?: number;
  };
  portfolio?: {
    averageLoanSize?: number;
    totalDisbursed?: number;
    totalOutstanding?: number;
    totalRepaid?: number;
  };
  repaymentRate?: number;
  totalDisbursed?: number;
  totalOutstanding?: number;
  totalRepaid?: number;
  totalRepayments?: number;
}

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-500 ',
  disbursed: 'bg-blue-500 ',
  pending: 'bg-yellow-500 ',
  approved: 'bg-emerald-500 ',
  completed: 'bg-gray-500 ',
  rejected: 'bg-red-500 ',
  defaulted: 'bg-red-700 ',
};

function KeyMetric({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | undefined;
}) {
  return (
    <Card role="group" aria-label={label} aria-busy={value === undefined}>
      <CardContent className="pt-6">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{label}</p>
          <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
        </div>
        <p className="mt-2 text-xl font-bold tabular-nums [overflow-wrap:anywhere] sm:text-2xl">
          {value ?? 'Loading…'}
        </p>
      </CardContent>
    </Card>
  );
}

/** A single figure, or "Unavailable" when the portfolio service does not report it. */
function MetricCard({
  icon: Icon,
  title,
  value,
  note,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  value: string | undefined;
  note: string;
}) {
  return (
    <Card role="group" aria-label={title}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Icon className="h-4 w-4" aria-hidden />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {value === undefined ? (
          <div className="text-lg font-semibold text-muted-foreground">Unavailable</div>
        ) : (
          <div className="text-2xl font-bold tabular-nums">{value}</div>
        )}
        <p className="mt-1 text-xs text-muted-foreground">
          {value === undefined ? 'Not reported by the portfolio service' : note}
        </p>
      </CardContent>
    </Card>
  );
}

/**
 * The portfolio queries take no date range: every figure covers all loans to date and updates
 * live, so the page states that window instead of offering period or refresh controls.
 */
const PortfolioAnalytics: React.FC<PortfolioAnalyticsProps> = () => {
  // Convex reactive queries
  const portfolioRaw = useConvexQuery(api.analytics.getPortfolioSummary, {});
  const clientRaw = useConvexQuery(api.analytics.getClientMetrics);
  const riskRaw = useConvexQuery(api.analytics.getRiskMetrics);

  const loading = portfolioRaw === undefined;

  const metrics: PortfolioMetrics | null = useMemo(() => {
    if (!portfolioRaw) return null;
    const portfolio = portfolioRaw as unknown as RawPortfolioSummary;
    const statusCounts = portfolio.byStatus ?? {
      active: portfolio.loans?.active ?? 0,
      approved: portfolio.loans?.approved ?? 0,
      completed: portfolio.loans?.completed ?? 0,
      pending: portfolio.loans?.pending ?? 0,
      rejected: portfolio.loans?.rejected ?? 0,
    };

    return {
      totalDisbursed: portfolio.totalDisbursed ?? portfolio.portfolio?.totalDisbursed ?? 0,
      totalOutstanding: portfolio.totalOutstanding ?? portfolio.portfolio?.totalOutstanding ?? 0,
      totalRepaid:
        portfolio.totalRepayments ?? portfolio.totalRepaid ?? portfolio.portfolio?.totalRepaid ?? 0,
      averageLoanAmount: portfolio.portfolio?.averageLoanSize ?? 0,
      // Not reported by analytics.getPortfolioSummary today: undefined renders "Unavailable".
      averageInterestRate: portfolio.averageInterestRate,
      averageTerm: portfolio.averageTerm,
      byStatus: statusCounts,
      byPurpose: portfolio.byPurpose ?? {},
      clientCount: clientRaw?.totalClients,
      repaymentRate: portfolio.repaymentRate,
      // getRiskMetrics returns a fraction of outstanding principal; shown once, as a percentage.
      overdueRatioPercent: riskRaw ? riskRaw.nplRatio * 100 : undefined,
    };
  }, [portfolioRaw, clientRaw, riskRaw]);

  if (loading) {
    return (
      <div role="status" className="flex items-center justify-center h-96">
        <Loader2 className="h-8 w-8 motion-safe:animate-spin text-muted-foreground" aria-hidden />
        <span className="sr-only">Loading portfolio analytics</span>
      </div>
    );
  }

  const totalStatusLoans = Object.values(metrics?.byStatus || {}).reduce((a, b) => a + b, 0);
  const overdueRatio = metrics?.overdueRatioPercent;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Portfolio Analytics</h2>
          <p className="text-muted-foreground" data-testid="analytics-window">
            Portfolio figures have no date filter and update as records change.
          </p>
        </div>
      </div>

      {/* Key Metrics: label row with a small icon, value across the full card width */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 min-[1400px]:grid-cols-4">
        <KeyMetric
          icon={DollarSign}
          label="Total Disbursed"
          value={formatNAD(metrics?.totalDisbursed || 0)}
        />
        <KeyMetric
          icon={Target}
          label="Outstanding Balance"
          value={formatNAD(metrics?.totalOutstanding || 0)}
        />
        <KeyMetric
          icon={CheckCircle}
          label="Total Repaid"
          value={formatNAD(metrics?.totalRepaid || 0)}
        />
        <KeyMetric
          icon={Users}
          label="Total Clients"
          value={metrics?.clientCount?.toLocaleString()}
        />
      </div>

      {/* Performance Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <BarChart3 className="h-4 w-4" />
              Average outstanding balance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums [overflow-wrap:anywhere]">
              {formatNAD(metrics?.averageLoanAmount || 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Across active, funded and disbursed loans
            </p>
          </CardContent>
        </Card>

        <MetricCard
          icon={Percent}
          title="Average interest rate"
          value={
            metrics?.averageInterestRate === undefined
              ? undefined
              : `${metrics.averageInterestRate.toFixed(1)}%`
          }
          note="Annual percentage rate"
        />

        <MetricCard
          icon={Clock}
          title="Average term"
          value={
            metrics?.averageTerm === undefined
              ? undefined
              : `${Math.round(metrics.averageTerm)} months`
          }
          note="Loan duration"
        />
      </div>

      {/* Status & Risk Analysis */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Loan Status Distribution */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PieChart className="h-5 w-5" />
              Loan Status Distribution
            </CardTitle>
            <CardDescription>Breakdown of loans by current status</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {Object.entries(metrics?.byStatus || {}).map(([status, count]) => {
                const percentage = totalStatusLoans > 0 ? (count / totalStatusLoans) * 100 : 0;
                return (
                  <div key={status} className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <div
                          className={cn(
                            'w-3 h-3 rounded-full',
                            STATUS_COLORS[status] || 'bg-gray-400'
                          )}
                        />
                        <span>{humaniseStatus(status)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{count}</span>
                        <span className="text-muted-foreground">({percentage.toFixed(1)}%)</span>
                      </div>
                    </div>
                    <Progress
                      value={percentage}
                      aria-label={`${humaniseStatus(status)} share of loans`}
                      aria-valuetext={`${count} of ${totalStatusLoans} loans`}
                      className="h-2"
                    />
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Risk Metrics */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Risk Metrics
            </CardTitle>
            <CardDescription>Portfolio health indicators</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div role="group" aria-label="Repayment rate">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-sm">Repayment rate</span>
                {metrics?.repaymentRate === undefined ? (
                  <span className="text-sm text-muted-foreground">Unavailable</span>
                ) : (
                  <Badge variant={metrics.repaymentRate >= 80 ? 'default' : 'destructive'}>
                    {metrics.repaymentRate.toFixed(1)}%
                  </Badge>
                )}
              </div>
              {metrics?.repaymentRate !== undefined && (
                <Progress
                  value={metrics.repaymentRate}
                  aria-label="Repayment rate"
                  className="h-3"
                />
              )}
              <p className="mt-1 text-xs text-muted-foreground">Target: 85%+</p>
            </div>

            <div role="group" aria-label="Overdue ratio" aria-busy={overdueRatio === undefined}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-sm">Overdue ratio (NPL)</span>
                {overdueRatio === undefined ? (
                  <span className="h-5 w-14 rounded bg-muted motion-safe:animate-pulse" />
                ) : (
                  <Badge variant={overdueRatio <= 5 ? 'default' : 'destructive'}>
                    {overdueRatio.toFixed(1)}%
                  </Badge>
                )}
              </div>
              <Progress value={overdueRatio} aria-label="Overdue ratio" className="h-3" />
              <p className="mt-1 text-xs text-muted-foreground">
                Overdue instalments as a share of outstanding principal. Target: below 5%
              </p>
            </div>

            <div className="border-t pt-4">
              <h4 className="mb-3 text-sm font-medium">Portfolio health</h4>
              <div className="flex items-center gap-2">
                {overdueRatio === undefined ? (
                  <span className="text-sm text-muted-foreground">Loading…</span>
                ) : overdueRatio <= 3 ? (
                  <>
                    <CheckCircle className="h-5 w-5 text-green-600" aria-hidden />
                    <span className="font-medium text-green-700">Healthy</span>
                  </>
                ) : overdueRatio <= 7 ? (
                  <>
                    <AlertTriangle className="h-5 w-5 text-yellow-600" aria-hidden />
                    <span className="font-medium text-yellow-800">Moderate risk</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-5 w-5 text-red-600" aria-hidden />
                    <span className="font-medium text-red-700">High risk</span>
                  </>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Loan Purpose Distribution */}
      <Card>
        <CardHeader>
          <CardTitle>Loan Purpose Distribution</CardTitle>
          <CardDescription>What clients are borrowing for</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {Object.entries(metrics?.byPurpose || {}).map(([purpose, count]) => (
              <div
                key={purpose}
                className="p-4 border border-border rounded-lg text-center bg-card"
              >
                <div className="text-2xl font-bold text-foreground">{count}</div>
                <div className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                  {purpose}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default PortfolioAnalytics;
