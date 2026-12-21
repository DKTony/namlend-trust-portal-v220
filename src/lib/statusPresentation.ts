/**
 * One meaning per status: the label, tone and icon a borrower sees for a payment or loan state.
 *
 * Tones map to the `--status-*` colour pairs in `src/index.css`, each tested at 4.5:1 or better.
 * A status the map does not know is humanised ("awaiting_bank_reply" → "Awaiting bank reply") and
 * shown in the neutral tone, so a raw machine state never reaches the screen.
 */
import dashboard from '@/i18n/locales/en/dashboard.json';
import {
  AlertTriangle,
  Ban,
  Banknote,
  CheckCircle2,
  CircleDashed,
  CircleDot,
  Clock,
  FileText,
  Loader,
  Send,
  Undo2,
  XCircle,
  type LucideIcon,
} from 'lucide-react';

export const STATUS_TONES = [
  'pending',
  'approved',
  'rejected',
  'active',
  'completed',
  'overdue',
  'neutral',
] as const;
export type StatusTone = (typeof STATUS_TONES)[number];

/** Literal class strings so Tailwind keeps them. */
export const STATUS_TONE_CLASSES: Record<StatusTone, string> = {
  pending:
    'border-transparent bg-[hsl(var(--status-pending-bg))] text-[hsl(var(--status-pending))]',
  approved:
    'border-transparent bg-[hsl(var(--status-approved-bg))] text-[hsl(var(--status-approved))]',
  rejected:
    'border-transparent bg-[hsl(var(--status-rejected-bg))] text-[hsl(var(--status-rejected))]',
  active: 'border-transparent bg-[hsl(var(--status-active-bg))] text-[hsl(var(--status-active))]',
  completed:
    'border-transparent bg-[hsl(var(--status-completed-bg))] text-[hsl(var(--status-completed))]',
  overdue:
    'border-transparent bg-[hsl(var(--status-overdue-bg))] text-[hsl(var(--status-overdue))]',
  neutral: 'border-border bg-muted text-foreground',
};

export interface StatusPresentation {
  /** i18n key in the `dashboard` namespace. */
  labelKey: string;
  /** English label, also the translation fallback. */
  label: string;
  tone: StatusTone;
  icon: LucideIcon;
}

type Entry = Pick<StatusPresentation, 'tone' | 'icon'>;

const PAYMENT: Record<string, Entry> = {
  pending: { tone: 'pending', icon: Clock },
  processing: { tone: 'pending', icon: Loader },
  completed: { tone: 'completed', icon: CheckCircle2 },
  failed: { tone: 'rejected', icon: XCircle },
  reversed: { tone: 'neutral', icon: Undo2 },
  refunded: { tone: 'neutral', icon: Undo2 },
};

const LOAN: Record<string, Entry> = {
  draft: { tone: 'neutral', icon: FileText },
  submitted: { tone: 'pending', icon: Send },
  under_review: { tone: 'pending', icon: Clock },
  approved: { tone: 'approved', icon: CheckCircle2 },
  rejected: { tone: 'rejected', icon: XCircle },
  funded: { tone: 'active', icon: Banknote },
  active: { tone: 'active', icon: CircleDot },
  paid_off: { tone: 'completed', icon: CheckCircle2 },
  defaulted: { tone: 'overdue', icon: AlertTriangle },
  written_off: { tone: 'neutral', icon: Ban },
};

export function humaniseStatus(status: string): string {
  const words = status.replace(/[_-]+/g, ' ').trim().toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : 'Unknown';
}

function present(
  status: string,
  entries: Record<string, Entry>,
  labels: Record<string, string>,
  namespace: string
): StatusPresentation {
  const entry = Object.prototype.hasOwnProperty.call(entries, status) ? entries[status] : undefined;
  return {
    labelKey: `${namespace}.${status}`,
    label: (entry && labels[status]) || humaniseStatus(status),
    tone: entry?.tone ?? 'neutral',
    icon: entry?.icon ?? CircleDashed,
  };
}

export const paymentStatusPresentation = (status: string): StatusPresentation =>
  present(status, PAYMENT, dashboard.paymentStatus, 'paymentStatus');

export const loanStatusPresentation = (status: string): StatusPresentation =>
  present(status, LOAN, dashboard.status, 'status');
