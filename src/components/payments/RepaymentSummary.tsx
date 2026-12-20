import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { api, type Id } from '@/integrations/convex/api';
import { formatNAD } from '@/utils/currency';
import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';

type Schedule = FunctionReturnType<typeof api.payments.getPaymentSchedule>;
type Quote = FunctionReturnType<typeof api.payments.getPayoffQuote>;

interface RepaymentSummaryProps {
  loanId: string;
  principal: number;
  quote: Quote | undefined;
  progress?: number;
  onSelectPayoff?: (amount: string) => void;
  payoffButtonId?: string;
}

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Africa/Windhoek',
});

// The schedule query is ordered by creation, not by due date. Only show the
// unpaid portion of the earliest open row, as in getMyPortfolioSummary.
function nextInstalment(schedule: Schedule, loanId: string) {
  let first: Schedule[number] | undefined;
  for (const row of schedule) {
    if (row.loanId !== loanId || !['scheduled', 'partially_paid', 'overdue'].includes(row.status))
      continue;
    if (row.totalDue <= (row.paidAmount ?? 0)) continue;
    if (!first || row.dueDate < first.dueDate) first = row;
  }
  if (!first || !(first.dueDate > 0) || !Number.isFinite(new Date(first.dueDate).getTime()))
    return null;
  const remaining = first.totalDue - (first.paidAmount ?? 0);
  if (!Number.isFinite(remaining)) return null;
  return { date: dateFormatter.format(first.dueDate), remaining, status: first.status };
}

/** Repayment information for one loan. Only an actual quote can fill the payoff amount. */
export function RepaymentSummary({
  loanId,
  principal,
  quote,
  progress,
  onSelectPayoff,
  payoffButtonId = 'payment-payoff-button',
}: RepaymentSummaryProps) {
  const schedule = useQuery(api.payments.getPaymentSchedule, { loanId: loanId as Id<'loans'> });
  const next = schedule && nextInstalment(schedule, loanId);
  const payoff = quote?.payoffQuote;
  const hasPayoff = payoff != null && Number.isFinite(payoff) && payoff > 0;

  return (
    <section
      className="space-y-3 rounded-xl border border-border bg-muted/50 p-4 text-sm text-foreground"
      aria-label="Repayment details"
      data-testid="repayment-summary"
    >
      <div aria-live="polite" data-testid="repayment-next-due">
        {schedule === undefined ? (
          <p className="text-muted-foreground">Loading due date…</p>
        ) : next ? (
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <div>
              <p className="text-muted-foreground">
                {next.status === 'overdue' ? 'Overdue since' : 'Next due'}
              </p>
              <p className="font-medium">{next.date}</p>
            </div>
            <div className="text-right">
              {next.status === 'partially_paid' && <p className="text-xs">Partially paid</p>}
              <p className="text-lg font-semibold tabular-nums" data-testid="instalment-remaining">
                {formatNAD(next.remaining)}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-muted-foreground">Due date unavailable</p>
        )}
      </div>
      <dl className="space-y-2 border-t border-border pt-3">
        <div className="flex flex-wrap justify-between gap-x-2 gap-y-1">
          <dt className="text-muted-foreground">Outstanding balance (principal)</dt>
          <dd className="font-medium tabular-nums" data-testid="repayment-principal">
            {formatNAD(principal)}
          </dd>
        </div>
        {progress != null && (
          <div className="flex items-center gap-2">
            <dt className="sr-only">Repayment progress</dt>
            <dd className="flex w-full items-center gap-2">
              <Progress
                className="h-1.5"
                value={progress}
                aria-label="Repayment progress"
                indicatorClassName="motion-reduce:transition-none"
              />
              <span className="shrink-0 text-xs tabular-nums">{progress}% paid</span>
            </dd>
          </div>
        )}
        <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 font-semibold">
          <dt>Payoff quote</dt>
          <dd aria-live="polite" className="tabular-nums" data-testid="repayment-payoff">
            {quote === undefined ? 'Loading…' : hasPayoff ? formatNAD(payoff) : 'Unavailable'}
          </dd>
        </div>
      </dl>
      {hasPayoff && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-[8rem] flex-1 text-xs text-muted-foreground">
            Includes interest due. Processing fees are separate.
          </p>
          {onSelectPayoff && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onSelectPayoff(String(payoff))}
              data-testid={payoffButtonId}
              aria-label={`Pay full ${formatNAD(payoff)}`}
            >
              Pay full
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
