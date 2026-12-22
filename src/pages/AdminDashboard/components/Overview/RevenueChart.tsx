import { ThemedCard } from '@/components/ui/ThemedCard';
import { cn } from '@/lib/utils';
import { formatNAD } from '@/utils/currency';
import React from 'react';

interface RevenueData {
  month: string;
  revenue: number;
  disbursed: number;
  repayments: number;
}

interface RevenueChartProps {
  data: RevenueData[];
  loading?: boolean;
  chartType?: 'line' | 'bar';
}

const RevenueChart: React.FC<RevenueChartProps> = ({ data, loading = false }) => {
  if (loading) {
    return (
      <ThemedCard className="bg-card border-border" aria-busy>
        <div className="pb-4 border-b border-border mb-4">
          <h3 className={cn('text-lg font-semibold', 'font-sans text-foreground')}>
            Disbursements and repayments
          </h3>
        </div>
        <div className="h-80 flex items-center justify-center">
          <div className="text-muted-foreground motion-safe:animate-pulse">Loading series…</div>
        </div>
      </ThemedCard>
    );
  }

  return (
    <ThemedCard>
      <div className="pb-4 border-b border-border mb-4">
        <h3 className={cn('text-lg font-semibold', 'font-sans text-foreground')}>
          Disbursements and repayments
        </h3>
        <p className="text-sm text-muted-foreground mt-1">
          Amounts recorded each month in this portfolio
        </p>
      </div>
      {data.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8">No monthly activity to display yet.</p>
      ) : (
        // Scrolls sideways on narrow screens; focusable and named so keyboard users can scroll it too.
        <div
          className="overflow-x-auto rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          tabIndex={0}
          role="region"
          aria-label="Disbursements and repayments by month"
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground border-b border-border">
                <th className="py-2 pr-3 whitespace-nowrap">Month</th>
                <th className="py-2 pr-3 text-right whitespace-nowrap">Disbursed</th>
                <th className="py-2 text-right whitespace-nowrap">Repayments</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.month} className="border-b border-border/60">
                  <td className="py-2 pr-3 font-medium whitespace-nowrap">{row.month}</td>
                  <td className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">
                    {formatNAD(row.disbursed)}
                  </td>
                  <td className="py-2 text-right tabular-nums whitespace-nowrap">
                    {formatNAD(row.repayments)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ThemedCard>
  );
};

export default RevenueChart;
