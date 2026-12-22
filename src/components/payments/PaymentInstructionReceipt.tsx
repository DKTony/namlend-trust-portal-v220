import { ThemedButton } from '@/components/ui/ThemedButton';
import type { RepaymentInstruction } from '@/hooks/useRepaymentInstruction';
import { recordedPaymentMethod } from '@/lib/paymentMethods';
import { LenderVerification } from './PaymentMethodPicker';
import { formatNAD } from '@/utils/currency';
import { Check, Clock, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface PaymentInstructionReceiptProps {
  result: RepaymentInstruction;
  loanId: string;
  onDone: () => void;
  onPayMore?: () => void;
  doneLabel?: string;
}

/**
 * What a borrower sees after recording a payment instruction: the reference to quote,
 * the exact total to pay, and how to complete it. The payment is still pending, so it
 * deliberately shows no "new balance" — that changes only once staff confirm receipt.
 */
export function PaymentInstructionReceipt({
  result,
  loanId,
  onDone,
  onPayMore,
  doneLabel = 'Done',
}: PaymentInstructionReceiptProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const referenceRef = useRef<HTMLSpanElement>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const steps = recordedPaymentMethod(result.method);

  // Move focus to the result so keyboard and screen-reader users land on it.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  // Say what happened. If the browser refuses (permission, insecure page), select the reference
  // so the borrower can copy it by hand.
  const copyReference = async () => {
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(result.referenceNumber);
      setCopyState('copied');
    } catch {
      const node = referenceRef.current;
      const selection = window.getSelection();
      if (node && selection) {
        selection.removeAllRanges();
        selection.selectAllChildren(node);
      }
      setCopyState('failed');
    }
  };

  return (
    <div className="flex flex-col items-center gap-5 py-5" data-testid="payment-receipt">
      <div className="w-full max-w-sm space-y-2 rounded-xl bg-[hsl(var(--status-pending-bg))] p-4 text-foreground">
        <h3
          ref={headingRef}
          tabIndex={-1}
          data-testid="payment-instruction-status"
          className="flex scroll-mt-24 items-center gap-2 text-xl font-bold tracking-tight"
        >
          <Clock className="h-5 w-5 shrink-0 text-[hsl(var(--status-pending))]" aria-hidden />
          Awaiting payment
        </h3>
        <p className="text-sm">
          Your instruction is pending. Recording this reference does not transfer money or change
          your loan balance.
        </p>
      </div>

      <div className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-muted/50 p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Your reference
          </p>
          <div className="mt-1 flex items-center justify-between gap-3">
            <span
              ref={referenceRef}
              className="min-w-0 select-all break-all font-mono text-lg font-bold text-foreground"
              data-testid="payment-reference"
            >
              {result.referenceNumber}
            </span>
            <ThemedButton
              variant="outline"
              size="sm"
              onClick={copyReference}
              aria-label="Copy reference"
              className="shrink-0 gap-1.5"
            >
              {copyState === 'copied' ? (
                <Check className="h-4 w-4" aria-hidden />
              ) : (
                <Copy className="h-4 w-4" aria-hidden />
              )}
              <span aria-hidden>{copyState === 'copied' ? 'Copied' : 'Copy'}</span>
            </ThemedButton>
          </div>
          <p role="status" className="mt-1 min-h-5 text-xs text-muted-foreground">
            {copyState === 'copied'
              ? 'Reference copied.'
              : copyState === 'failed'
                ? 'Could not copy. The reference is selected: copy it with your keyboard or long-press.'
                : ''}
          </p>
        </div>

        <div
          className="space-y-2 border-t border-border pt-3 text-sm"
          data-testid="receipt-guidance"
        >
          <p className="font-medium text-foreground">
            {steps?.label ?? 'Payment method unavailable'}
          </p>
          {steps && <p className="text-foreground">{steps.guidance}</p>}
          <LenderVerification loanId={loanId} />
        </div>

        <dl className="space-y-2 border-t border-border pt-3 text-sm tabular-nums">
          <div className="flex flex-wrap justify-between gap-x-2">
            <dt className="text-muted-foreground">Payment</dt>
            <dd className="text-foreground">{formatNAD(result.amount)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-2">
            <dt className="text-muted-foreground">Processing fee</dt>
            <dd className="text-foreground" data-testid="payment-fee">
              {formatNAD(result.fee)}
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-2 text-base font-bold">
            <dt className="text-foreground">Total to pay</dt>
            <dd className="text-foreground" data-testid="payment-total">
              {formatNAD(result.total)}
            </dd>
          </div>
        </dl>
      </div>

      <div className="flex w-full max-w-sm flex-col gap-3 sm:flex-row">
        <ThemedButton className="flex-1" onClick={onDone}>
          {doneLabel}
        </ThemedButton>
        {onPayMore && (
          <ThemedButton variant="outline" className="flex-1" onClick={onPayMore}>
            Make another payment
          </ThemedButton>
        )}
      </div>
    </div>
  );
}
