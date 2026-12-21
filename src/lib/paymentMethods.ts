import type { EntitlementContext } from '@/hooks/useEntitlements';
import { Banknote, Building2, CalendarDays, Smartphone, Zap } from 'lucide-react';

// Borrower-facing choices only. An instruction records a reference, never a
// transfer destination. IPS supplies its creditor on the resulting transaction.
export const PAYMENT_METHODS = [
  {
    id: 'ips',
    icon: Zap,
    method: 'ips',
    label: 'IPS',
    action: 'reviewIps',
    guidance:
      'Request a transfer from a registered payment address. Verify the recipient with your lender before approving a request.',
  },
  {
    id: 'bank',
    icon: Building2,
    method: 'bank_transfer',
    label: 'Bank transfer (EFT)',
    action: 'getInstructions',
    guidance:
      'Confirm the account holder, bank and account details with your lender before transferring the total. Use your payment reference.',
  },
  {
    id: 'mobile',
    icon: Smartphone,
    method: 'mobile_money',
    label: 'Mobile money',
    action: 'getInstructions',
    guidance:
      'Confirm the mobile provider, recipient name and number with your lender before sending the total. Use your payment reference.',
  },
  {
    id: 'card',
    icon: CalendarDays,
    method: 'debit_order',
    label: 'Debit order',
    action: 'getDebitReference',
    guidance:
      'Confirm your debit order mandate, collection date and amount with your lender. This reference does not authorize a debit order.',
  },
  {
    id: 'agent',
    icon: Banknote,
    method: 'cash',
    label: 'Cash at an agent',
    action: 'getInstructions',
    guidance:
      'Confirm the agent and location with your lender before paying cash. Show your payment reference and ask for a receipt.',
  },
] as const;

export type UiPaymentMethod = (typeof PAYMENT_METHODS)[number]['id'];

export function repaymentMethods({
  hasFeature,
  isLoading,
}: Pick<EntitlementContext, 'hasFeature' | 'isLoading'>) {
  if (isLoading || !hasFeature('clientPayments')) return [];
  const ipsEnabled = hasFeature('clientBanking') && hasFeature('ippOnboarding');
  return PAYMENT_METHODS.filter(({ id }) => id !== 'ips' || ipsEnabled);
}

export function toCanonicalPaymentMethod(method: string): string {
  return PAYMENT_METHODS.find(({ id }) => id === method)?.method ?? method;
}

export function recordedPaymentMethod(method: string | undefined) {
  return PAYMENT_METHODS.find((item) => item.method === method);
}

/** One key per payment attempt, so a retried submit can't record the payment twice. */
export function newPaymentAttemptKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
