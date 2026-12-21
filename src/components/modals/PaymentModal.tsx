import { IPSPaymentModal } from '@/components/ips/IPSPaymentModal';
import { PaymentLoanLabel } from '@/components/payments/PaymentLoanLabel';
import { PaymentInstructionReceipt } from '@/components/payments/PaymentInstructionReceipt';
import { RepaymentSummary } from '@/components/payments/RepaymentSummary';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ThemedButton } from '@/components/ui/ThemedButton';
import { toast } from '@/hooks/use-toast';
import { usePaymentOptions } from '@/hooks/usePaymentOptions';
import { type LoanWithDetails, useFetchActiveLoans } from '@/hooks/useFetchActiveLoans';
import {
  type RepaymentInstruction,
  useRepaymentInstruction,
} from '@/hooks/useRepaymentInstruction';
import { api, type Id } from '@/integrations/convex/api';
import { userFacingError } from '@/lib/mutationError';
import { PaymentBreakdown } from '@/components/payments/PaymentBreakdown';
import { PaymentMethodPicker } from '@/components/payments/PaymentMethodPicker';
import { formatNAD } from '@/utils/currency';
import { validatePaymentAmount } from '@/utils/paymentValidation';
import { useQuery } from 'convex/react';
import { ArrowRight, CheckCircle2, Loader2, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// Non-IPS methods record a pending payment INSTRUCTION that staff confirm once the
// money arrives — no card/account details are collected here. IPS is handed to
// IPSPaymentModal, which initiates the transfer over the rail.

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  /** Called once a payment has been recorded or an IPS payment completed. */
  onPaymentSuccess?: () => void;
  /** Preselect this loan when the modal opens (e.g. "Make payment" on a loan card). */
  initialLoanId?: string;
}

export default function PaymentModal({
  isOpen,
  onClose,
  userId,
  onPaymentSuccess,
  initialLoanId,
}: PaymentModalProps) {
  const { t } = useTranslation('payment');
  const options = usePaymentOptions('bank');
  const paymentMethod = options.selected?.id ?? '';
  const {
    loans: activeLoans,
    isLoading: fetchingDetails,
    selectedLoan: selectedLoanDetails,
    selectedLoanId,
    setSelectedLoanId,
  } = useFetchActiveLoans({ userId, enabled: isOpen });

  const [paymentAmount, setPaymentAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [receipt, setReceipt] = useState<{ result: RepaymentInstruction; loanId: string } | null>(
    null
  );
  const [ipsLoan, setIpsLoan] = useState<LoanWithDetails | null>(null);

  const selectedLoan = selectedLoanDetails?.id || '';
  const quote = useQuery(
    api.payments.getPayoffQuote,
    selectedLoan ? { loanId: selectedLoan as Id<'loans'> } : 'skip'
  );
  const { fee, submitInstruction } = useRepaymentInstruction(
    paymentMethod,
    selectedLoan,
    paymentAmount
  );
  const amountValue = parseFloat(paymentAmount || '0');
  const totalAmount = amountValue + (fee ?? 0);

  // Preselect the loan the borrower came from; otherwise auto-select a sole loan.
  useEffect(() => {
    if (!isOpen || ipsLoan || selectedLoanId || activeLoans.length === 0) return;
    const preferred = activeLoans.find((loan) => loan.id === initialLoanId);
    if (preferred) setSelectedLoanId(preferred.id);
    else if (!initialLoanId && activeLoans.length === 1) setSelectedLoanId(activeLoans[0].id);
  }, [isOpen, ipsLoan, initialLoanId, activeLoans, selectedLoanId, setSelectedLoanId]);

  // Reset the result when the modal opens
  useEffect(() => {
    if (isOpen) setReceipt(null);
  }, [isOpen]);

  const handlePayment = async () => {
    if (!selectedLoan || !paymentMethod || !paymentAmount || fee === undefined || loading) {
      toast({
        title: 'Missing Information',
        description: 'Please fill in all required fields.',
        variant: 'destructive',
      });
      return;
    }

    // Use the same server quote and existing UI validation as /payment.
    const amountValidation = validatePaymentAmount(
      amountValue,
      Math.max(selectedLoanDetails?.outstanding_balance ?? NaN, quote?.payoffQuote ?? 0)
    );
    if (!amountValidation.valid) {
      toast({
        title: 'Invalid Amount',
        description: amountValidation.message,
        variant: 'destructive',
      });
      return;
    }

    // IPS moves the money over the rail; it must not be recorded as an instruction.
    if (paymentMethod === 'ips') {
      if (selectedLoanDetails) setIpsLoan(selectedLoanDetails);
      return;
    }

    setLoading(true);
    try {
      const result = await submitInstruction();
      setReceipt({ result, loanId: selectedLoan });
      onPaymentSuccess?.();
    } catch (error) {
      toast({
        title: t('toast.failedTitle'),
        description: userFacingError(error, t('toast.failedDescription')),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setIpsLoan(null);
    setSelectedLoanId('');
    options.setChoice(undefined);
    setPaymentAmount('');
    setReceipt(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl max-h-[min(85vh,calc(100dvh-2rem))] overflow-hidden p-0 gap-0 bg-background border-border flex flex-col">
        {/* Header */}
        <DialogHeader className="p-6 border-b border-border bg-background/95 backdrop-blur-xl shrink-0 z-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center border border-border">
                <Wallet className="h-5 w-5 text-primary" aria-hidden />
              </div>
              <div>
                <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
                  {receipt ? 'Payment instruction' : 'Make Payment'}
                </DialogTitle>
                <DialogDescription className="text-muted-foreground text-xs mt-0.5">
                  {receipt
                    ? 'Keep your reference until payment is confirmed.'
                    : 'Check the method, amount and recipient before paying.'}
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        {receipt ? (
          <div className="flex-1 overflow-y-auto px-6">
            <PaymentInstructionReceipt
              result={receipt.result}
              loanId={receipt.loanId}
              onDone={handleClose}
              onPayMore={() => setReceipt(null)}
            />
          </div>
        ) : fetchingDetails ? (
          <div className="flex-1 flex flex-col items-center justify-center p-12 text-muted-foreground">
            <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" aria-hidden />
            <p className="text-sm" role="status">
              Loading loan details...
            </p>
          </div>
        ) : activeLoans.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-12 text-muted-foreground border-2 border-dashed border-border m-6 rounded-2xl">
            <CheckCircle2 className="h-12 w-12 text-muted-foreground mb-4" aria-hidden />
            <h3 className="text-lg font-bold text-foreground mb-1">All Caught Up!</h3>
            <p className="text-sm max-w-xs text-center">
              You don't have any active loans requiring payment at this time.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto grid md:grid-cols-2">
            {/* Left Panel: Loan & Amount */}
            <div className="p-6 space-y-6 border-b md:border-b-0 md:border-r border-border">
              {/* Loan Selector */}
              <div className="space-y-3">
                <Label
                  htmlFor="payment-loan"
                  className="text-xs text-muted-foreground uppercase tracking-wider font-semibold"
                >
                  Select Loan
                </Label>
                <Select
                  disabled={loading}
                  value={selectedLoan}
                  onValueChange={(value) => {
                    setSelectedLoanId(value);
                    setPaymentAmount('');
                  }}
                >
                  <SelectTrigger
                    id="payment-loan"
                    data-testid="payment-loan-select"
                    className="bg-secondary border-transparent h-auto min-h-12 text-foreground [&>span]:line-clamp-none [&>span]:min-w-0"
                  >
                    <SelectValue placeholder="Choose a loan" />
                  </SelectTrigger>
                  <SelectContent className="w-[var(--radix-select-trigger-width)] bg-popover border-border">
                    {activeLoans.map((loan) => (
                      <SelectItem
                        key={loan.id}
                        value={loan.id}
                        className="text-foreground focus:bg-accent focus:text-accent-foreground"
                      >
                        <PaymentLoanLabel loan={loan} principal={loan.amount} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedLoanDetails && (
                <RepaymentSummary
                  loanId={selectedLoan}
                  principal={selectedLoanDetails.outstanding_balance}
                  quote={quote}
                  progress={selectedLoanDetails.progress_percent}
                  onSelectPayoff={setPaymentAmount}
                />
              )}

              {/* Amount Input */}
              <div className="space-y-3">
                <Label
                  htmlFor="payment-amount"
                  className="text-xs text-muted-foreground uppercase tracking-wider font-semibold"
                >
                  Payment Amount
                </Label>
                <div className="relative">
                  <span
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-bold"
                    aria-hidden
                  >
                    N$
                  </span>
                  <Input
                    id="payment-amount"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    data-testid="payment-amount-input"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    className="pl-10 bg-secondary border-transparent text-foreground text-lg h-12 focus:ring-ring focus:border-primary"
                    placeholder="0.00"
                  />
                </div>
                {selectedLoanDetails && selectedLoanDetails.monthly_payment > 0 && (
                  <ThemedButton
                    variant="outline"
                    size="sm"
                    onClick={() => setPaymentAmount(String(selectedLoanDetails.monthly_payment))}
                    data-testid="payment-monthly-button"
                  >
                    Monthly ({formatNAD(selectedLoanDetails.monthly_payment)})
                  </ThemedButton>
                )}
              </div>
            </div>

            {/* Right Panel: Method & Action */}
            <div className="p-6 bg-muted/30 space-y-6 flex flex-col h-full">
              <div className="space-y-3 flex-1">
                <PaymentMethodPicker options={options} loanId={selectedLoan} />
              </div>

              {/* Summary and the next action for this method */}
              {options.selected && (
                <div className="space-y-4 pt-4 border-t border-border mt-auto">
                  <PaymentBreakdown amount={amountValue} fee={fee} total={totalAmount} />

                  <ThemedButton
                    data-testid="payment-confirm-button"
                    onClick={handlePayment}
                    disabled={loading || !paymentAmount || !selectedLoan || fee === undefined}
                    className="h-auto w-full min-h-12 whitespace-normal bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    {loading ? (
                      t('recording')
                    ) : fee === undefined ? (
                      t('loadingFee')
                    ) : (
                      <span className="flex items-center gap-2">
                        {t(`actions.${options.selected.action}`)}
                        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                      </span>
                    )}
                  </ThemedButton>
                </div>
              )}
            </div>
          </div>
        )}

        {ipsLoan && (
          <IPSPaymentModal
            isOpen
            loan={ipsLoan}
            available={selectedLoan === ipsLoan.id && paymentMethod === 'ips'}
            amount={paymentAmount}
            onAmountChange={setPaymentAmount}
            outstandingBalance={
              selectedLoanDetails?.outstanding_balance ?? ipsLoan.outstanding_balance
            }
            monthlyPayment={selectedLoanDetails?.monthly_payment}
            onClose={(outcome) => {
              if (outcome === 'confirmed') onPaymentSuccess?.();
              if (outcome === 'cancelled') setIpsLoan(null);
              else handleClose();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
