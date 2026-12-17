/**
 * Client payment instructions — the fee and the reference a borrower quotes.
 *
 * A borrower paying by EFT, mobile money, debit order or cash at an agent records an
 * instruction here and then moves the money outside the app; staff confirm it once it
 * lands. Both numbers the borrower acts on are decided on the server:
 *
 *  - the processing fee, so what the screen tells them to pay is what gets recorded
 *    (two client screens used to hardcode it, one of them without ever sending it);
 *  - the reference, so it is short enough to type into a banking app and is unique.
 *
 * IPS repayments do not come through here: they are initiated over the rail by
 * `initiateIpsRepayment`, which settles the money itself.
 */

import { GenericMutationCtx, GenericQueryCtx } from 'convex/server';
import { DataModel, Doc } from '../_generated/dataModel';
import { getNumericRule } from './ruleEvaluator';

type Ctx = GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>;

/** Methods a borrower can record an instruction for (canonical payment method values). */
export const INSTRUCTION_METHODS = [
  'bank_transfer',
  'mobile_money',
  'debit_order',
  'cash',
] as const;
export type InstructionMethod = (typeof INSTRUCTION_METHODS)[number];

export function isInstructionMethod(method: string): method is InstructionMethod {
  return (INSTRUCTION_METHODS as readonly string[]).includes(method);
}

/**
 * Processing fee policy for repayment instructions: a percentage of the payment,
 * capped. Both values are business rules so an institution can change them without a
 * deploy; these are the fallbacks when no rule is seeded.
 */
export const DEFAULT_PROCESSING_FEE_PERCENT = 2.5;
export const DEFAULT_PROCESSING_FEE_CAP_NAD = 50;

export interface ProcessingFeePolicy {
  /** Percentage of the payment amount, e.g. 2.5 for 2.5%. */
  percent: number;
  /** Most the fee can be, in NAD. */
  capNAD: number;
}

/**
 * The processing fee, in NAD, added on top of a payment of `amount` by `method`.
 *
 * IPS goes over the instant-payment rail and carries no fee. Other methods pay
 * `percent` of the amount, capped at `capNAD` (2.5% and N$50 by default: N$18.91 on a
 * N$756.50 instalment, N$50 from N$2,000 up). Worked in whole cents so the fee is
 * exact to the cent; part-cents round half up. Non-positive or misconfigured inputs
 * give no fee rather than a negative one.
 */
export function processingFeeFor(
  method: string,
  amount: number,
  policy: ProcessingFeePolicy
): number {
  if (method === 'ips') return 0;
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const percent = Number.isFinite(policy.percent) ? Math.max(0, policy.percent) : 0;
  const capCents = Number.isFinite(policy.capNAD)
    ? Math.max(0, Math.round(policy.capNAD * 100))
    : 0;
  const amountCents = Math.round(amount * 100);
  const feeCents = Math.round((amountCents * percent) / 100);
  return Math.min(feeCents, capCents) / 100;
}

/** Resolve the fee for a payment from the institution's business rules. */
export async function resolveProcessingFee(
  ctx: Ctx,
  method: string,
  amount: number
): Promise<number> {
  if (method === 'ips') return 0;
  const [percent, capNAD] = await Promise.all([
    getNumericRule(ctx, 'PAYMENT_PROCESSING_FEE_PERCENT', DEFAULT_PROCESSING_FEE_PERCENT),
    getNumericRule(ctx, 'PAYMENT_PROCESSING_FEE_CAP', DEFAULT_PROCESSING_FEE_CAP_NAD),
  ]);
  return processingFeeFor(method, amount, { percent, capNAD });
}

/**
 * Build the reference for the next payment on a loan: the loan number plus a running
 * payment count, e.g. `OGFS-2026-000123-P03`.
 *
 * The count is read from the loan's own payments inside the calling mutation, so two
 * submissions on the same loan at the same instant conflict and are serialised by
 * Convex rather than both taking P03. (The global sequence counter is deliberately not
 * used — see lib/referenceNumbers.ts.) Loans that predate loan numbers fall back to a
 * stable tag from the loan id.
 */
export function formatPaymentReference(loan: Doc<'loans'>, sequence: number): string {
  const base = loan.loanNumber ?? `PAY-${String(loan._id).slice(-6).toUpperCase()}`;
  return `${base}-P${String(sequence).padStart(2, '0')}`;
}
