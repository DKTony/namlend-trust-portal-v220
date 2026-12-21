import { cn } from '@/lib/utils';
import { formatNAD } from '@/utils/currency';
import { useTranslation } from 'react-i18next';

interface PaymentBreakdownProps {
  amount: number;
  /** Undefined while the server quote for this exact amount and method loads. */
  fee: number | undefined;
  /** The caller's total (amount plus the quoted fee). Only shown once the fee is known. */
  total: number;
  className?: string;
}

/**
 * Amount, processing fee and total, shown directly above the payment action.
 * A total is never displayed before its fee: a borrower must not read a smaller figure
 * first and then see it grow. The complete quote is announced once, politely.
 */
export function PaymentBreakdown({ amount, fee, total, className }: PaymentBreakdownProps) {
  const { t } = useTranslation('payment');
  const pending = fee === undefined;
  const announce = !pending && amount > 0;

  return (
    <div className={className}>
      <dl
        role="group"
        aria-label={t('summary.groupLabel')}
        aria-busy={pending}
        className="space-y-3 text-sm tabular-nums"
      >
        <div className="flex flex-wrap justify-between gap-x-2">
          <dt className="text-muted-foreground">{t('summary.paymentAmount')}</dt>
          <dd className="font-medium">{formatNAD(Number.isFinite(amount) ? amount : 0)}</dd>
        </div>
        <div className="flex flex-wrap justify-between gap-x-2">
          <dt className="text-muted-foreground">{t('summary.processingFee')}</dt>
          <dd
            className={cn('whitespace-nowrap font-medium', pending && 'text-muted-foreground')}
            data-testid="payment-fee"
          >
            {pending ? t('summary.calculatingFee') : formatNAD(fee)}
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 border-t border-border pt-3 font-semibold">
          <dt>{t('summary.totalAmount')}</dt>
          <dd
            className={cn('text-lg', pending && 'text-base font-medium text-muted-foreground')}
            data-testid="payment-total"
          >
            {pending ? t('summary.totalPending') : formatNAD(total)}
          </dd>
        </div>
      </dl>
      <p className="sr-only" aria-live="polite" data-testid="payment-quote-status">
        {announce ? t('summary.announce', { total: formatNAD(total), fee: formatNAD(fee) }) : ''}
      </p>
    </div>
  );
}
