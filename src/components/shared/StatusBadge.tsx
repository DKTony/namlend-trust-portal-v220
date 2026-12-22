import { ThemedBadge } from '@/components/ui/ThemedBadge';
import { cn } from '@/lib/utils';
import {
  STATUS_TONE_CLASSES,
  loanStatusPresentation,
  paymentStatusPresentation,
} from '@/lib/statusPresentation';
import { useTranslation } from 'react-i18next';

interface StatusBadgeProps {
  kind: 'payment' | 'loan';
  status: string;
  /** More specific wording for the same state; the tone and icon still come from `status`. */
  label?: string;
  className?: string;
  'data-testid'?: string;
}

/** A status label with its tone and icon, so the state never depends on colour alone. */
export function StatusBadge({ kind, status, label, className, ...rest }: StatusBadgeProps) {
  const { t } = useTranslation('dashboard');
  const p = kind === 'loan' ? loanStatusPresentation(status) : paymentStatusPresentation(status);
  const Icon = p.icon;
  return (
    <ThemedBadge
      {...rest}
      data-status={status}
      className={cn('w-fit shrink-0 gap-1', STATUS_TONE_CLASSES[p.tone], className)}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {label ?? t(p.labelKey, { defaultValue: p.label })}
    </ThemedBadge>
  );
}

export default StatusBadge;

/** The round icon beside a payment row: same tone and icon as its badge, hidden from assistive tech. */
export function PaymentStatusGlyph({ status }: { status: string }) {
  const p = paymentStatusPresentation(status);
  const Icon = p.icon;
  return (
    <div
      aria-hidden
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
        STATUS_TONE_CLASSES[p.tone]
      )}
    >
      <Icon className="h-5 w-5" />
    </div>
  );
}
