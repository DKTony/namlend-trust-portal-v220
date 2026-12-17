import { ThemedButton } from '@/components/ui/ThemedButton';
import type { RepaymentInstruction } from '@/hooks/useRepaymentInstruction';
import { PAYMENT_COMPLETION_STEPS } from '@/lib/paymentMethods';
import { formatNAD } from '@/utils/currency';
import { Check, CheckCircle2, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface PaymentInstructionReceiptProps {
  result: RepaymentInstruction;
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
  onDone,
  onPayMore,
  doneLabel = 'Done',
}: PaymentInstructionReceiptProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState(false);
  const steps = PAYMENT_COMPLETION_STEPS[result.method];

  // Move focus to the result so keyboard and screen-reader users land on it.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const copyReference = async () => {
    try {
      await navigator.clipboard.writeText(result.referenceNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-6 py-8" data-testid="payment-receipt">
      <CheckCircle2 className="h-12 w-12 text-green-600" aria-hidden />
      <div className="space-y-1 text-center">
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold tracking-tight text-foreground outline-none"
        >
          Payment instruction recorded
        </h3>
        <p className="mx-auto max-w-sm text-sm text-muted-foreground">
          Your balance updates once we confirm the money has arrived.
        </p>
      </div>

      <div className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-muted/50 p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Your reference
          </p>
          <div className="mt-1 flex items-center justify-between gap-3">
            <span
              className="font-mono text-lg font-bold text-foreground"
              data-testid="payment-reference"
            >
              {result.referenceNumber}
            </span>
            <ThemedButton
              variant="outline"
              size="sm"
              onClick={copyReference}
              aria-label={copied ? 'Reference copied' : 'Copy reference'}
            >
              {copied ? (
                <Check className="h-4 w-4" aria-hidden />
              ) : (
                <Copy className="h-4 w-4" aria-hidden />
              )}
            </ThemedButton>
          </div>
        </div>

        {steps && (
          <div className="border-t border-border pt-3 text-sm">
            <p className="font-medium text-foreground">{steps.title}</p>
            <p className="text-muted-foreground">{steps.howTo}</p>
          </div>
        )}

        <dl className="space-y-2 border-t border-border pt-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Payment</dt>
            <dd className="text-foreground">{formatNAD(result.amount)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Processing fee</dt>
            <dd className="text-foreground">{formatNAD(result.fee)}</dd>
          </div>
          <div className="flex justify-between text-base font-bold">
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
