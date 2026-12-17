import { IPSPaymentModal } from '@/components/ips';
import { PaymentInstructionReceipt } from '@/components/payments/PaymentInstructionReceipt';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ThemedButton } from '@/components/ui/ThemedButton';
import { toast } from '@/hooks/use-toast';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useFetchActiveLoans } from '@/hooks/useFetchActiveLoans';
import {
  type RepaymentInstruction,
  useRepaymentInstruction,
} from '@/hooks/useRepaymentInstruction';
import { userFacingError } from '@/lib/mutationError';
import { PAYMENT_COMPLETION_STEPS } from '@/lib/paymentMethods';
import { cn } from '@/lib/utils';
import { formatNAD } from '@/utils/currency';
import { validatePaymentAmount } from '@/utils/paymentValidation';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  Receipt,
  Shield,
  Smartphone,
  Wallet,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';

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

const METHODS = [
  { id: 'ips', icon: Zap, label: 'IPP Instant', highlight: true },
  { id: 'bank', icon: Building2, label: 'Bank EFT', highlight: false },
  { id: 'mobile', icon: Smartphone, label: 'Mobile', highlight: false },
  { id: 'card', icon: CreditCard, label: 'Debit order', highlight: false },
  { id: 'agent', icon: MapPin, label: 'Agent', highlight: false },
] as const;

export default function PaymentModal({
  isOpen,
  onClose,
  userId,
  onPaymentSuccess,
  initialLoanId,
}: PaymentModalProps) {
  const { hasFeature } = useEntitlements();
  const bankingEnabled = hasFeature('clientBanking');
  const {
    loans: activeLoans,
    isLoading: fetchingDetails,
    selectedLoan: selectedLoanDetails,
    setSelectedLoanId,
  } = useFetchActiveLoans({ userId, enabled: isOpen });

  const [paymentMethod, setPaymentMethod] = useState<string>('bank');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [receipt, setReceipt] = useState<RepaymentInstruction | null>(null);
  const [showIPSModal, setShowIPSModal] = useState(false);

  const selectedLoan = selectedLoanDetails?.id || '';
  const { method, fee, submitInstruction } = useRepaymentInstruction(
    paymentMethod,
    selectedLoan,
    paymentAmount
  );
  const amountValue = parseFloat(paymentAmount || '0');
  const totalAmount = amountValue + (fee ?? 0);
  const completion = PAYMENT_COMPLETION_STEPS[method];

  // Preselect the loan the borrower came from; otherwise auto-select a sole loan.
  useEffect(() => {
    if (!isOpen || selectedLoan || activeLoans.length === 0) return;
    const preferred = activeLoans.find((loan) => loan.id === initialLoanId);
    if (preferred) setSelectedLoanId(preferred.id);
    else if (activeLoans.length === 1) setSelectedLoanId(activeLoans[0].id);
  }, [isOpen, initialLoanId, activeLoans, selectedLoan, setSelectedLoanId]);

  // Sync payment amount when selected loan changes
  useEffect(() => {
    if (selectedLoanDetails?.next_payment_amount != null) {
      setPaymentAmount(selectedLoanDetails.next_payment_amount.toString());
    }
  }, [selectedLoanDetails?.id, selectedLoanDetails?.next_payment_amount]);

  // Reset the result when the modal opens
  useEffect(() => {
    if (isOpen) setReceipt(null);
  }, [isOpen]);

  useEffect(() => {
    if (!bankingEnabled && paymentMethod === 'ips') setPaymentMethod('bank');
  }, [bankingEnabled, paymentMethod]);

  const handlePayment = async () => {
    if (!selectedLoan || !paymentMethod || !paymentAmount) {
      toast({
        title: 'Missing Information',
        description: 'Please fill in all required fields.',
        variant: 'destructive',
      });
      return;
    }

    const amountValidation = validatePaymentAmount(
      amountValue,
      selectedLoanDetails?.outstanding_balance ?? NaN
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
      setShowIPSModal(true);
      return;
    }

    setLoading(true);
    try {
      const result = await submitInstruction();
      setReceipt(result);
      toast({
        title: 'Payment instruction recorded',
        description: `Quote reference ${result.referenceNumber} when you pay ${formatNAD(result.total)}.`,
      });
      onPaymentSuccess?.();
    } catch (error) {
      toast({
        title: 'Payment Failed',
        description: userFacingError(error, "We couldn't record your payment. Please try again."),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setSelectedLoanId('');
    setPaymentMethod('bank');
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
              <div className="h-10 w-10 rounded-xl bg-blue-500/10 flex items-center justify-center border border-blue-500/20">
                <Wallet className="h-5 w-5 text-blue-500" aria-hidden />
              </div>
              <div>
                <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
                  Make Payment
                </DialogTitle>
                <DialogDescription className="text-muted-foreground text-xs mt-0.5">
                  Secure, encrypted transaction
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        {receipt ? (
          <div className="flex-1 overflow-y-auto px-6">
            <PaymentInstructionReceipt
              result={receipt}
              onDone={handleClose}
              onPayMore={() => setReceipt(null)}
            />
          </div>
        ) : fetchingDetails ? (
          <div className="flex-1 flex flex-col items-center justify-center p-12 text-muted-foreground">
            <Loader2 className="h-8 w-8 animate-spin text-blue-500 mb-4" aria-hidden />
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
                <Select value={selectedLoan} onValueChange={(value) => setSelectedLoanId(value)}>
                  <SelectTrigger
                    id="payment-loan"
                    data-testid="payment-loan-select"
                    className="bg-secondary border-transparent h-12 text-foreground"
                  >
                    <SelectValue placeholder="Choose a loan" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover border-border">
                    {activeLoans.map((loan) => (
                      <SelectItem
                        key={loan.id}
                        value={loan.id}
                        className="text-foreground focus:bg-accent focus:text-accent-foreground"
                      >
                        <span className="font-medium">{formatNAD(loan.amount)} Loan</span>
                        <span className="ml-2 text-muted-foreground text-xs">
                          Due: {formatNAD(loan.next_payment_amount)}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Balance Card */}
              {selectedLoanDetails && (
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-zinc-900 to-black border border-zinc-800 p-5 group shadow-lg shadow-black/40 text-white">
                  <div className="absolute top-0 right-0 p-3 opacity-10" aria-hidden>
                    <Receipt className="h-24 w-24 text-white transform rotate-12" />
                  </div>
                  <div className="relative z-10">
                    <p className="text-xs text-zinc-400 uppercase tracking-wider mb-1">
                      Outstanding Balance
                    </p>
                    <div className="flex items-baseline gap-2 mb-4">
                      <span className="text-2xl font-bold tracking-tight">
                        {formatNAD(selectedLoanDetails.outstanding_balance ?? 0)}
                      </span>
                      <Badge
                        variant="secondary"
                        className="bg-blue-500/10 text-blue-300 hover:bg-blue-500/20 border-0 text-[10px]"
                      >
                        {selectedLoanDetails.progress_percent ?? 0}% Paid
                      </Badge>
                    </div>
                    <Progress
                      value={selectedLoanDetails.progress_percent ?? 0}
                      aria-label="Repayment progress"
                      className="h-1.5 bg-zinc-800 mb-4"
                      indicatorClassName="bg-blue-500"
                    />
                    <div className="flex justify-between text-xs text-zinc-400">
                      <span>
                        Next Due:{' '}
                        <span className="text-zinc-200">
                          {(() => {
                            try {
                              if (!selectedLoanDetails.next_due_date) return 'N/A';
                              const date = new Date(selectedLoanDetails.next_due_date);
                              if (isNaN(date.getTime())) return 'N/A';
                              return date.toLocaleDateString('en-ZA', {
                                day: 'numeric',
                                month: 'short',
                              });
                            } catch {
                              return 'N/A';
                            }
                          })()}
                        </span>
                      </span>
                      <span>
                        Amt:{' '}
                        <span className="text-blue-300">
                          {formatNAD(selectedLoanDetails.next_payment_amount ?? 0)}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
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
                    data-testid="payment-amount-input"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    className="pl-10 bg-secondary border-transparent text-foreground text-lg h-12 focus:ring-blue-500/20 focus:border-blue-500"
                    placeholder="0.00"
                  />
                </div>
                {selectedLoanDetails && (
                  <div className="flex gap-2">
                    <ThemedButton
                      variant="outline"
                      size="sm"
                      className="flex-1 bg-secondary border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/80 text-xs h-8"
                      onClick={() =>
                        setPaymentAmount(selectedLoanDetails.monthly_payment.toString())
                      }
                    >
                      Monthly
                    </ThemedButton>
                    {selectedLoanDetails.outstanding_balance >
                      selectedLoanDetails.monthly_payment && (
                      <ThemedButton
                        variant="outline"
                        size="sm"
                        className="flex-1 bg-secondary border-transparent text-blue-600 hover:text-blue-700 hover:bg-blue-500/10 text-xs h-8"
                        onClick={() =>
                          setPaymentAmount(selectedLoanDetails.outstanding_balance.toString())
                        }
                      >
                        Pay Full
                      </ThemedButton>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Panel: Method & Action */}
            <div className="p-6 bg-muted/30 space-y-6 flex flex-col h-full">
              <div className="space-y-3 flex-1">
                <p
                  id="payment-method-label"
                  className="text-xs text-muted-foreground uppercase tracking-wider font-semibold"
                >
                  Payment Method
                </p>
                <div
                  className="grid grid-cols-3 gap-2"
                  role="group"
                  aria-labelledby="payment-method-label"
                >
                  {METHODS.filter((m) => m.id !== 'ips' || bankingEnabled).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`payment-method-${m.id}`}
                      aria-pressed={paymentMethod === m.id}
                      onClick={() => setPaymentMethod(m.id)}
                      className={cn(
                        'flex flex-col items-center justify-center gap-2 p-3 rounded-xl border transition-all duration-200 relative',
                        paymentMethod === m.id
                          ? 'bg-blue-500/10 border-blue-500/50 text-blue-700'
                          : m.highlight
                            ? 'bg-green-500/5 border-green-500/30 text-green-700 hover:bg-green-500/10'
                            : 'bg-card border-border text-muted-foreground hover:bg-accent hover:text-foreground'
                      )}
                    >
                      <m.icon className="h-5 w-5" aria-hidden />
                      <span className="text-xs font-medium">{m.label}</span>
                    </button>
                  ))}
                </div>

                <div className="mt-4 pt-4 border-t border-border">
                  {paymentMethod === 'ips' ? (
                    <div className="space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
                      <div className="p-3 bg-green-500/10 border border-green-500/20 rounded-lg">
                        <div className="flex items-center gap-2 text-green-700 text-sm font-medium mb-1">
                          <Zap className="h-4 w-4" aria-hidden />
                          <span>Instant Payment</span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Pay instantly using your VPA. Funds are transferred in real-time.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <CheckCircle2 className="h-3 w-3 text-green-600" aria-hidden />
                        <span>No additional fees</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <CheckCircle2 className="h-3 w-3 text-green-600" aria-hidden />
                        <span>Secure bank-to-bank transfer</span>
                      </div>
                    </div>
                  ) : (
                    completion && (
                      <div className="space-y-2 rounded-lg bg-muted/50 p-3 text-sm animate-in fade-in slide-in-from-top-2 duration-200">
                        <p className="font-medium text-foreground">{completion.title}</p>
                        <p className="text-muted-foreground">
                          Submitting records your payment instruction and gives you a reference.{' '}
                          {completion.howTo} Your balance updates once the payment is confirmed.
                        </p>
                      </div>
                    )
                  )}
                </div>
              </div>

              {/* Summary & Pay Button */}
              <div className="space-y-4 pt-4 border-t border-border mt-auto">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">Amount</span>
                  <span className="text-foreground">{formatNAD(amountValue)}</span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">Processing fee</span>
                  <span className="text-foreground" data-testid="payment-fee">
                    {fee === undefined ? '…' : formatNAD(fee)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-lg font-bold">
                  <span className="text-foreground">Total</span>
                  <span className="text-foreground">{formatNAD(totalAmount)}</span>
                </div>

                <ThemedButton
                  data-testid="payment-confirm-button"
                  onClick={handlePayment}
                  disabled={loading || !paymentAmount || !selectedLoan || fee === undefined}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white h-12 text-lg font-medium shadow-lg shadow-blue-900/20"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                      <span className="sr-only">Recording payment</span>
                    </>
                  ) : (
                    <span className="flex items-center gap-2">
                      Confirm Payment <ArrowRight className="h-4 w-4" aria-hidden />
                    </span>
                  )}
                </ThemedButton>

                <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Shield className="h-3 w-3" aria-hidden />
                  <span>256-bit SSL Encrypted</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {bankingEnabled && selectedLoanDetails && (
          <IPSPaymentModal
            isOpen={showIPSModal}
            onClose={() => setShowIPSModal(false)}
            loanId={selectedLoan}
            outstandingBalance={selectedLoanDetails.outstanding_balance}
            monthlyPayment={selectedLoanDetails.monthly_payment}
            onSuccess={() => {
              setShowIPSModal(false);
              toast({
                title: 'Payment Successful',
                description: 'Your IPS payment has been processed successfully.',
              });
              onPaymentSuccess?.();
              handleClose();
            }}
            onError={(error) => {
              toast({ title: 'Payment Failed', description: error, variant: 'destructive' });
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
