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

/** Fee used when no PAYMENT_PROCESSING_FEE business rule is seeded (today's N$25). */
export const DEFAULT_PROCESSING_FEE_NAD = 25;

/**
 * The processing fee, in NAD, for a payment of `amount` by `method`.
 *
 * `configuredFee` is the institution's PAYMENT_PROCESSING_FEE rule (or the default).
 * Today every instruction method carries the same flat fee and IPS carries none —
 * the behaviour both client screens had, now in one place.
 */
export function processingFeeFor(method: string, _amount: number, configuredFee: number): number {
  if (method === 'ips') return 0;
  return Math.max(0, Math.round(configuredFee * 100) / 100);
}

/** Resolve the fee for a method from business rules. */
export async function resolveProcessingFee(
  ctx: Ctx,
  method: string,
  amount: number
): Promise<number> {
  const configured = await getNumericRule(
    ctx,
    'PAYMENT_PROCESSING_FEE',
    DEFAULT_PROCESSING_FEE_NAD
  );
  return processingFeeFor(method, amount, configured);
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
