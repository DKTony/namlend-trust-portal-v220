import { api } from '@/integrations/convex/api';
import type { Id } from '@/integrations/convex/api';
import { newPaymentAttemptKey, toCanonicalPaymentMethod } from '@/lib/paymentMethods';
import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useCallback, useEffect, useRef } from 'react';

export type RepaymentInstruction = FunctionReturnType<typeof api.payments.submitRepayment>;

/**
 * Fee quote and submission for a borrower's repayment instruction (EFT, mobile money,
 * debit order, cash). The fee shown and the fee recorded both come from the server.
 *
 * Each payment attempt carries one idempotency key. Retrying after an error reuses it,
 * so if the first try actually went through the server returns that payment instead
 * of recording a second. Changing the loan, method or amount starts a new attempt.
 */
export function useRepaymentInstruction(uiMethod: string, loanId: string, amount: string) {
  const method = toCanonicalPaymentMethod(uiMethod);
  const isIps = method === 'ips';
  // The fee is a percentage of the amount, so the quote is for this exact amount.
  const parsedAmount = parseFloat(amount);
  const hasAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const quote = useQuery(
    api.payments.getPaymentFeeQuote,
    !method || isIps || !hasAmount ? 'skip' : { method, amount: parsedAmount }
  );
  const submit = useMutation(api.payments.submitRepayment);
  const attemptKey = useRef<string | null>(null);

  useEffect(() => {
    attemptKey.current = null;
  }, [loanId, method, amount]);

  const submitInstruction = useCallback(async (): Promise<RepaymentInstruction> => {
    attemptKey.current ??= newPaymentAttemptKey();
    const result = await submit({
      loanId: loanId as Id<'loans'>,
      amount: parseFloat(amount),
      method,
      idempotencyKey: attemptKey.current,
    });
    attemptKey.current = null; // the next payment is a new attempt
    return result;
  }, [submit, loanId, amount, method]);

  /**
   * Undefined while the quote for the current amount loads. IPS goes over the rail and
   * carries no fee, and there is no fee until an amount is entered.
   */
  const fee: number | undefined = isIps || !hasAmount ? 0 : quote?.fee;
  return { method, fee, submitInstruction };
}
