import { ThemedCard } from '@/components/ui/ThemedCard';
import { cn } from '@/lib/utils';
import { formatNAD } from '@/utils/currency';
import { AlertTriangle, DollarSign, TrendingUp, Users } from 'lucide-react';
import React from 'react';

/** A figure is `undefined` while the query that supplies it is still loading. */
interface FinancialMetrics {
  totalClients: number | undefined;
  totalDisbursed: number;
  totalRepayments: number;
  overduePayments: number | undefined;
}

interface FinancialSummaryCardsProps {
  metrics: FinancialMetrics | null;
  loading?: boolean;
  showOverdue?: boolean;
}

const FinancialSummaryCards: React.FC<FinancialSummaryCardsProps> = ({
  metrics,
  loading = false,
  showOverdue = true,
}) => {
  const formatCurrency = (amount: number) => formatNAD(amount);

  const cards = [
    {
      title: 'Total Clients',
      value: metrics?.totalClients,
      icon: Users,
      color: 'text-blue-600 ',
      bgColor: 'bg-blue-50 ',
      format: (val: number) => val.toLocaleString(),
    },
    {
      title: 'Total Disbursed',
      value: metrics?.totalDisbursed,
      icon: DollarSign,
      color: 'text-green-600 ',
      bgColor: 'bg-green-50 ',
      format: formatCurrency,
    },
    {
      title: 'Total Repayments',
      value: metrics?.totalRepayments,
      icon: TrendingUp,
      color: 'text-emerald-600 ',
      bgColor: 'bg-emerald-50 ',
      format: formatCurrency,
    },
  ];
  if (showOverdue) {
    cards.push({
      title: 'Overdue Payments',
      value: metrics?.overduePayments,
      icon: AlertTriangle,
      color: 'text-red-600 ',
      bgColor: 'bg-red-50 ',
      format: formatCurrency,
    });
  }

  const grid = cn(
    'grid grid-cols-1 gap-6 md:grid-cols-2',
    showOverdue ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
  );

  if (loading) {
    return (
      <div className={grid}>
        {cards.map((card) => (
          <ThemedCard key={card.title} aria-busy className="motion-safe:animate-pulse">
            <div className="flex flex-row items-center justify-between space-y-0 pb-2">
              <div className="h-4 bg-muted rounded w-24"></div>
              <div className="h-4 w-4 bg-muted rounded"></div>
            </div>
            <div>
              <div className="h-8 bg-muted rounded w-32 mb-2"></div>
              <div className="h-3 bg-muted rounded w-20"></div>
            </div>
          </ThemedCard>
        ))}
      </div>
    );
  }

  return (
    <div className={grid}>
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <ThemedCard
            key={card.title}
            role="group"
            aria-label={card.title}
            aria-busy={card.value === undefined}
          >
            <div className="flex flex-row items-center justify-between space-y-0 pb-2 mb-2">
              <h3 className="text-sm font-medium text-muted-foreground">{card.title}</h3>
              <div className={`p-2 rounded-full ${card.bgColor}`} aria-hidden>
                <Icon className={`h-4 w-4 ${card.color}`} />
              </div>
            </div>
            {card.value === undefined ? (
              <div>
                <div className="mb-2 h-8 w-32 rounded bg-muted motion-safe:animate-pulse" />
                <div className="h-3 w-20 rounded bg-muted motion-safe:animate-pulse" />
              </div>
            ) : (
              <div>
                <div
                  className={cn(
                    'text-xl sm:text-2xl font-bold mb-1 tabular-nums [overflow-wrap:anywhere]',
                    'font-sans text-foreground'
                  )}
                >
                  {card.format(card.value)}
                </div>
                <p className="text-xs text-muted-foreground">
                  {card.title === 'Overdue Payments' && card.value > 0
                    ? 'Requires attention'
                    : 'Updated in real-time'}
                </p>
              </div>
            )}
          </ThemedCard>
        );
      })}
    </div>
  );
};

export default FinancialSummaryCards;
