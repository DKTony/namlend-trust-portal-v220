/**
 * Payment methods as the borrower screens name them, mapped to the canonical values
 * the backend records (see convex/lib/paymentInstructions.ts), plus what the borrower
 * does to complete each one. Shared by the Payment page and PaymentModal so the two
 * can't drift apart again.
 */

export type UiPaymentMethod = 'ips' | 'bank' | 'mobile' | 'card' | 'agent';

const CANONICAL: Record<UiPaymentMethod, string> = {
  ips: 'ips',
  bank: 'bank_transfer',
  mobile: 'mobile_money',
  card: 'debit_order',
  agent: 'cash',
};

export function toCanonicalPaymentMethod(method: string): string {
  return CANONICAL[method as UiPaymentMethod] ?? method;
}

/** How the borrower completes a recorded instruction, keyed by canonical method. */
export const PAYMENT_COMPLETION_STEPS: Record<string, { title: string; howTo: string }> = {
  bank_transfer: {
    title: 'Bank transfer (EFT)',
    howTo:
      'Transfer the total to OG Financial Services — FNB Namibia, acc 555 0123 4567, branch 280172 — using this reference.',
  },
  mobile_money: {
    title: 'Mobile money',
    howTo:
      'Send the total via MTC Maris or FNB eWallet to 081 555 0100 (OG Financial Services), quoting this reference.',
  },
  debit_order: {
    title: 'Debit order',
    howTo:
      'We collect the total from your registered bank account by debit order. No card details are needed.',
  },
  cash: {
    title: 'Cash at an agent',
    howTo:
      'Pay the total in cash at any OG Financial Services agent (Windhoek CBD · Katutura), quoting this reference.',
  },
};

/** One key per payment attempt, so a retried submit can't record the payment twice. */
export function newPaymentAttemptKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
