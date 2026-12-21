import { LenderVerification } from '@/components/payments/PaymentMethodPicker';
/**
 * IPS Payment Modal
 *
 * Modal for initiating IPS loan repayments
 */

import { PaymentLoanLabel } from '@/components/payments/PaymentLoanLabel';
import { RepaymentSummary } from '@/components/payments/RepaymentSummary';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { userFacingError } from '@/lib/mutationError';
import { api, type Id } from '@/integrations/convex/api';
import { formatNAD } from '@/utils/currency';
import { useIPSRepayment } from '@/hooks/useIPSPayment';
import { useQuery } from 'convex/react';
import { getDefaultVPA, useUserVPAs } from '@/hooks/useUserVPAs';
import type { InitiateIPSRepaymentResult } from '@/types/ips';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

interface IPSPaymentModalProps {
  isOpen: boolean;
  onClose: (outcome: 'cancelled' | 'submitted' | 'confirmed') => void;
  loan: { id: string; loanNumber?: string; purpose?: string };
  available: boolean;
  outstandingBalance: number;
  monthlyPayment?: number;
  amount: string;
  onAmountChange: (amount: string) => void;
}

type PaymentStep = 'amount' | 'vpa' | 'confirm' | 'processing' | 'result';

function IPSPaymentFlow({
  onClose,
  loan,
  available,
  outstandingBalance,
  monthlyPayment,
  amount,
  onAmountChange,
}: Omit<IPSPaymentModalProps, 'isOpen'>) {
  const loanId = loan.id;
  const navigate = useNavigate();
  const [step, setStep] = useState<PaymentStep>('amount');
  const [chosenVpaId, setChosenVpaId] = useState<string>();
  const [review, setReview] = useState<{ id: string; address: string; amount: number }>();
  const [result, setResult] = useState<InitiateIPSRepaymentResult | null>(null);
  const statusHeading = useRef<HTMLHeadingElement>(null);

  const { data: vpasData, isLoading: vpasLoading } = useUserVPAs();
  const repaymentMutation = useIPSRepayment();
  const savedVpas = vpasData?.vpas || [];
  const selectedVpaId = chosenVpaId ?? getDefaultVPA(savedVpas)?.id ?? '';
  const transaction = useQuery(
    api.ips.ipsTransactions.getTransaction,
    result?.ips_transaction_id
      ? { transactionId: result.ips_transaction_id as Id<'ipsTransactions'> }
      : 'skip'
  );

  useEffect(() => {
    if (step === 'result') statusHeading.current?.focus();
  }, [step]);

  // Settlement ceiling: outstanding principal + interest already due.
  // Falls back to the prop while the quote loads.
  const quote = useQuery(
    api.payments.getPayoffQuote,
    loanId ? { loanId: loanId as Id<'loans'> } : 'skip'
  );
  const settlementAmount = Math.max(outstandingBalance, quote?.payoffQuote ?? 0);

  const parsedAmount = Number(amount);
  // A rounded display must never authorize an amount with invisible fractions of a cent.
  const exactAmount =
    Number.isFinite(parsedAmount) && Number(parsedAmount.toFixed(2)) === parsedAmount;
  const isValidAmount =
    available && exactAmount && parsedAmount > 0 && parsedAmount <= settlementAmount;
  const selectedSavedVpa = savedVpas.find((v) => v.id === selectedVpaId);
  const canProceedToConfirm =
    isValidAmount &&
    selectedSavedVpa?.source === 'alias_directory' &&
    selectedSavedVpa.is_usable === true &&
    !!selectedSavedVpa.vpa_address;
  const canSubmit =
    canProceedToConfirm &&
    review?.amount === parsedAmount &&
    review.id === selectedSavedVpa.id &&
    review.address === selectedSavedVpa.vpa_address;

  const handleNext = () => {
    if (step === 'amount' && isValidAmount) {
      setStep('vpa');
    } else if (step === 'vpa' && canProceedToConfirm) {
      setChosenVpaId(selectedSavedVpa.id);
      setReview({
        id: selectedSavedVpa.id,
        address: selectedSavedVpa.vpa_address,
        amount: parsedAmount,
      });
      setStep('confirm');
    }
  };

  const handleBack = () => {
    setReview(undefined);
    setStep(step === 'confirm' ? 'vpa' : 'amount');
  };

  const handleSubmit = async () => {
    if (step !== 'confirm' || !canSubmit || !review || repaymentMutation.isPending) return;
    setStep('processing');
    try {
      const paymentResult = await repaymentMutation.mutateAsync({
        loanId,
        amount: review.amount,
        payerVpa: review.address,
        payerAliasId: review.id,
      });
      setResult(paymentResult);
    } catch (error) {
      setResult({
        success: false,
        message: userFacingError(
          error,
          'We could not verify the request. Check your loan’s IPS history before trying again.'
        ),
      });
    }
    setStep('result');
  };

  // The rail chooses the creditor. Neither the borrower's alias nor lender
  // branding is a substitute for the address on this specific request.
  const recipient = transaction?.creditorVpa?.trim() || result?.payee_vpa?.trim();
  const feedback = paymentFeedback(result, transaction?.status, transaction === null);
  const handleClose = () => {
    if (step === 'processing') return;
    onClose(!result ? 'cancelled' : feedback.confirmed ? 'confirmed' : 'submitted');
  };

  return (
    <Dialog open onOpenChange={handleClose}>
      <DialogContent className="grid-cols-1 sm:max-w-[500px]" data-testid="ips-payment-modal">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5" />
            Pay with IPS
          </DialogTitle>
          <DialogDescription asChild>
            <div className="pt-2 text-foreground" data-testid="ips-loan">
              <PaymentLoanLabel loan={loan} />
            </div>
          </DialogDescription>
        </DialogHeader>

        {!available && step !== 'processing' && step !== 'result' && (
          <p role="alert" className="text-sm text-destructive">
            IPS is no longer available for this loan. Close this window to review your options.
          </p>
        )}

        {/* Step: Amount Selection */}
        {step === 'amount' && (
          <div className="space-y-4 py-4">
            <RepaymentSummary
              loanId={loanId}
              principal={outstandingBalance}
              quote={quote}
              onSelectPayoff={available ? onAmountChange : undefined}
              payoffButtonId="ips-full-balance-btn"
            />

            <div className="space-y-2">
              <Label htmlFor="ips-amount">Payment Amount</Label>
              <Input
                id="ips-amount"
                inputMode="decimal"
                type="number"
                value={amount}
                onChange={(e) => onAmountChange(e.target.value)}
                placeholder="Enter amount"
                min={0}
                max={settlementAmount}
                step={0.01}
                data-testid="ips-amount-input"
              />

              {/* Quick amount buttons */}
              <div className="flex gap-2 flex-wrap">
                {!!monthlyPayment && monthlyPayment <= outstandingBalance && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onAmountChange(String(monthlyPayment))}
                    data-testid="ips-monthly-amount-btn"
                  >
                    Monthly ({formatNAD(monthlyPayment)})
                  </Button>
                )}
              </div>

              {settlementAmount > outstandingBalance && parsedAmount >= outstandingBalance && (
                <p className="text-xs text-muted-foreground">
                  Full settlement includes {formatNAD(settlementAmount - outstandingBalance)} of
                  interest already due.
                </p>
              )}
              {amount && !exactAmount && (
                <p className="text-sm text-destructive" role="alert">
                  Enter an amount with no more than two decimal places.
                </p>
              )}
              {parsedAmount > settlementAmount && (
                <p className="text-sm text-destructive" role="alert">
                  Amount cannot exceed the settlement amount
                </p>
              )}
            </div>
          </div>
        )}

        {/* Step: VPA Selection */}
        {step === 'vpa' && (
          <div className="space-y-4 py-4">
            <div className="rounded-lg bg-muted p-3">
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">Amount to Pay</span>
                <span className="font-semibold">{formatNAD(parsedAmount)}</span>
              </div>
            </div>

            <div className="space-y-3">
              <p id="ips-address-label" className="text-sm font-medium">
                Select Payment Address
              </p>

              {vpasLoading ? (
                <div role="status" className="flex items-center justify-center py-4">
                  <Loader2 className="h-5 w-5 motion-safe:motion-safe:animate-spin" aria-hidden />
                  <span className="sr-only">Loading…</span>
                </div>
              ) : (
                <RadioGroup
                  aria-labelledby="ips-address-label"
                  value={selectedVpaId}
                  onValueChange={setChosenVpaId}
                  className="space-y-2"
                >
                  {savedVpas.map((vpa) => (
                    <div
                      key={vpa.id}
                      className={`flex items-center space-x-3 rounded-lg border p-3 ${
                        vpa.is_usable === false
                          ? 'cursor-not-allowed opacity-60'
                          : 'cursor-pointer hover:bg-muted/50'
                      }`}
                      onClick={() => {
                        if (vpa.is_usable === false) return;
                        setChosenVpaId(vpa.id);
                      }}
                    >
                      <RadioGroupItem
                        value={vpa.id}
                        id={vpa.id}
                        aria-label={vpa.vpa_address}
                        disabled={vpa.is_usable === false}
                      />
                      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{vpa.vpa_address}</span>
                          {vpa.is_default && (
                            <Badge variant="secondary" className="text-xs">
                              Default
                            </Badge>
                          )}
                          {vpa.is_usable === false && (
                            <Badge variant="outline" className="text-xs">
                              Unavailable
                            </Badge>
                          )}
                        </div>
                        {vpa.account_holder_name && (
                          <span className="text-sm text-muted-foreground">
                            {vpa.account_holder_name}
                          </span>
                        )}
                        {vpa.is_usable === false && vpa.unavailable_reason && (
                          <p className="text-xs text-muted-foreground">{vpa.unavailable_reason}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </RadioGroup>
              )}

              {/* A new address must be registered and confirmed before it can repay a loan. */}
              <div className="rounded-lg border border-dashed border-input p-3 text-sm">
                <p className="text-muted-foreground">
                  {savedVpas.length > 0
                    ? 'Need a different address? Register and confirm it in Banking, then come back here to pay.'
                    : 'You have no confirmed IPS address yet. Register and confirm one in Banking, then come back here to pay.'}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() => {
                    onClose('cancelled');
                    navigate('/dashboard', { state: { tab: 'banking' } });
                  }}
                >
                  Open Banking
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === 'confirm' && review && (
          <div className="space-y-4">
            <h3 className="font-semibold">Review your payment</h3>
            <dl className="space-y-3 rounded-xl border border-border p-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">From</dt>
                <dd className="text-right font-medium [overflow-wrap:anywhere]">
                  {review.address}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Recipient</dt>
                <dd className="text-right font-medium" data-testid="ips-review-recipient">
                  Unavailable before request
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Processing fee</dt>
                <dd className="tabular-nums">{formatNAD(0)}</dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-t pt-3 font-semibold">
                <dt>Total to pay</dt>
                <dd className="text-lg tabular-nums" data-testid="ips-review-total">
                  {formatNAD(review.amount)}
                </dd>
              </div>
            </dl>
            <LenderVerification loanId={loanId} />
            {available &&
              (!canSubmit ? (
                <p className="text-sm text-destructive" role="alert">
                  Your payment details changed. Go back to review the amount and payment address.
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Check the recipient with your lender before approving payment.
                </p>
              ))}
          </div>
        )}

        <div role="status" aria-atomic="true" className="empty:sr-only">
          {step === 'processing' && (
            <div className="space-y-3 py-6 text-center">
              <Loader2
                className="mx-auto h-8 w-8 text-primary motion-safe:animate-spin"
                aria-hidden
              />
              <p>Sending your payment request for {formatNAD(parsedAmount)}…</p>
            </div>
          )}
          {step === 'result' && result && review && (
            <div className="space-y-4 py-2 text-center" data-testid="ips-result">
              <feedback.icon className="mx-auto h-10 w-10" aria-hidden />
              <h3
                tabIndex={-1}
                ref={statusHeading}
                className="text-xl font-semibold outline-none"
                data-testid="ips-result-title"
              >
                {feedback.title}
              </h3>
              <p className="text-2xl font-bold tabular-nums">{formatNAD(review.amount)}</p>
              <p className="text-sm text-muted-foreground">{feedback.description}</p>
              {result.success && (
                <div className="space-y-1 text-sm" data-testid="ips-result-recipient">
                  <p className="text-muted-foreground">IPS recipient</p>
                  {recipient ? (
                    <p className="font-medium [overflow-wrap:anywhere]">{recipient}</p>
                  ) : (
                    <p>
                      Recipient unavailable. Check the request with your lender before approving
                      payment.
                    </p>
                  )}
                </div>
              )}
              {(result.msg_id || result.ips_transaction_id) && (
                <div className="space-y-1 rounded-xl bg-muted p-3">
                  <p className="text-sm text-muted-foreground">Payment reference</p>
                  <p
                    className="select-all break-all font-mono font-semibold"
                    data-testid="ips-reference"
                  >
                    {result.msg_id || result.ips_transaction_id}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:space-x-0">
          {step === 'amount' && (
            <>
              <Button variant="outline" onClick={handleClose} data-testid="ips-cancel-btn">
                Cancel
              </Button>
              <Button onClick={handleNext} disabled={!isValidAmount} data-testid="ips-continue-btn">
                Continue
              </Button>
            </>
          )}

          {step === 'vpa' && (
            <>
              <Button variant="outline" onClick={handleBack} data-testid="ips-back-btn">
                Back
              </Button>
              <Button
                onClick={handleNext}
                disabled={!canProceedToConfirm}
                data-testid="ips-continue-btn"
              >
                Continue
              </Button>
            </>
          )}

          {step === 'confirm' && (
            <>
              <Button variant="outline" onClick={handleBack} data-testid="ips-back-btn">
                Back
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={!canSubmit}
                className="gap-2"
                data-testid="ips-pay-now-btn"
              >
                <CreditCard className="h-4 w-4" />
                Send IPS request
              </Button>
            </>
          )}

          {step === 'result' && (
            <Button onClick={handleClose} className="w-full" data-testid="ips-done-btn">
              {result?.success ? 'Done' : 'Close'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Initiation success means only that IPS has a request. Only the live transaction
// can confirm it. Never infer an updated balance from the requested amount.
function paymentFeedback(
  result: InitiateIPSRepaymentResult | null,
  status: string | undefined,
  missing: boolean
) {
  if (!result?.success) {
    return {
      icon: AlertTriangle,
      title: 'Request not confirmed',
      description: result?.message || 'Check your loan’s IPS history before trying again.',
    };
  }
  switch (status) {
    case 'completed':
      return {
        icon: CheckCircle2,
        title: 'Payment confirmed',
        description: 'IPS has confirmed your payment. Check your loan for the updated balance.',
        confirmed: true,
      };
    case 'failed':
      return {
        icon: XCircle,
        title: 'Payment failed',
        description:
          'IPS could not complete this payment. Contact support with your reference if you were charged.',
      };
    case 'reversed':
      return {
        icon: AlertTriangle,
        title: 'Payment reversed',
        description:
          'This payment was reversed. Check your loan or contact support with your reference.',
      };
    default:
      if (missing || !result.ips_transaction_id || status === 'timeout') {
        return {
          icon: AlertTriangle,
          title: 'Payment status unavailable',
          description:
            'Check your loan’s IPS history or contact support with your reference before trying again.',
        };
      }
      return {
        icon: Clock,
        title: 'Payment requested',
        description:
          'Confirmation is pending. Keep this reference and check the IPS tab on your loan before making another payment.',
      };
  }
}

export function IPSPaymentModal({ isOpen, ...props }: IPSPaymentModalProps) {
  // Reset the review on close or loan change, never on reactive quote or alias updates.
  return isOpen ? <IPSPaymentFlow key={props.loan.id} {...props} /> : null;
}

export default IPSPaymentModal;
