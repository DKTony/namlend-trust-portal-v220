import DashboardLayout from '@/components/Layout/DashboardLayout';
import { IPSPaymentModal } from '@/components/ips/IPSPaymentModal';
import { PaymentLoanLabel } from '@/components/payments/PaymentLoanLabel';
import { PaymentInstructionReceipt } from '@/components/payments/PaymentInstructionReceipt';
import { RepaymentSummary } from '@/components/payments/RepaymentSummary';
import { ThemedButton } from '@/components/ui/ThemedButton';
import { ThemedCard } from '@/components/ui/ThemedCard';
import { ThemedInput } from '@/components/ui/ThemedInput';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PaymentBreakdown } from '@/components/payments/PaymentBreakdown';
import { PaymentMethodPicker } from '@/components/payments/PaymentMethodPicker';
import { usePaymentOptions } from '@/hooks/usePaymentOptions';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import {
  type RepaymentInstruction,
  useRepaymentInstruction,
} from '@/hooks/useRepaymentInstruction';
import { api } from '@/integrations/convex/api';
import { userFacingError } from '@/lib/mutationError';
import { cn } from '@/lib/utils';
import type { Id } from '@/types/convex';
import { formatNAD } from '@/utils/currency';
import { validatePaymentAmount } from '@/utils/paymentValidation';
import { useQuery } from 'convex/react';
import { CreditCard, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate } from 'react-router-dom';

interface Loan {
  id: string;
  loanNumber?: string;
  purpose?: string;
  amount: number;
  outstanding_balance: number;
  monthly_payment: number;
  status: string;
  created_at: string;
}

export default function Payment() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation('payment');
  const options = usePaymentOptions('ips');
  const paymentMethod = options.selected?.id ?? '';
  const selfServiceEnabled = options.hasFeature('clientSelfService');
  const applicationsEnabled = options.hasFeature('clientApplications');
  // Convex reactive queries
  const rawLoans = useQuery(api.loans.getMyLoans, {});

  // Filter to loans that can be repaid via the server-side IPP repayment state machine.
  const activeLoans: Loan[] = (rawLoans ?? [])
    .filter(
      (l) =>
        ['active', 'disbursed', 'funded'].includes(l.status) &&
        (l.outstandingBalance ?? l.principal) > 0
    )
    .map((l) => {
      const principal = l.principal ?? l.amount ?? 0;
      const outstandingBalance = l.outstandingBalance ?? principal;
      return {
        id: l._id,
        loanNumber: l.loanNumber,
        purpose: l.purpose,
        amount: principal,
        outstanding_balance: outstandingBalance,
        monthly_payment: l.monthlyPayment ?? 0,
        status: l.status,
        created_at: l.createdAt ? new Date(l.createdAt).toISOString() : '',
      };
    });

  const [selectedLoan, setSelectedLoan] = useState<string>('');
  // A full repayment can remove the loan from the active list before the result is read.
  const [ipsLoan, setIpsLoan] = useState<Loan | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [receipt, setReceipt] = useState<{ result: RepaymentInstruction; loanId: string } | null>(
    null
  );
  const [activeTab] = useState('payments');
  // Fee and reference come from the server; see useRepaymentInstruction.
  const { fee: processingFee, submitInstruction } = useRepaymentInstruction(
    paymentMethod,
    selectedLoan,
    paymentAmount
  );

  const handleTabChange = (tab: string) => {
    if (tab === 'payments') return;
    if (tab === 'budget') {
      navigate('/budget');
      return;
    }
    if (tab === 'documents') {
      navigate('/kyc');
      return;
    }
    navigate('/dashboard', { state: { tab } });
  };

  // Settlement ceiling for the selected loan: outstanding principal plus
  // interest already due (payoff quote). Falls back to outstanding balance
  // while loading.
  const payoffQuote = useQuery(
    api.payments.getPayoffQuote,
    selectedLoan ? { loanId: selectedLoan as Id<'loans'> } : 'skip'
  );

  // Auto-select only when there is exactly one loan — with multiple loans the
  // user must choose explicitly so a payment can't silently target the wrong one.
  useEffect(() => {
    if (activeLoans.length === 1 && !selectedLoan) {
      setSelectedLoan(activeLoans[0].id);
    }
  }, [activeLoans, selectedLoan]);

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  const selectedLoanDetails = activeLoans.find((loan) => loan.id === selectedLoan);
  const totalAmount = parseFloat(paymentAmount || '0') + (processingFee ?? 0);
  const paymentCeiling = selectedLoanDetails
    ? Math.max(selectedLoanDetails.outstanding_balance, payoffQuote?.payoffQuote ?? 0)
    : NaN;

  // Inline validation feedback while the user types (only once an amount is entered)
  const amountValidation =
    paymentAmount && selectedLoanDetails
      ? validatePaymentAmount(parseFloat(paymentAmount), paymentCeiling)
      : { valid: true as const };

  const handlePayment = async () => {
    if (
      !selectedLoanDetails ||
      !paymentMethod ||
      paymentMethod === 'ips' ||
      !paymentAmount ||
      processingFee === undefined
    ) {
      toast({
        title: t('toast.missingInfoTitle'),
        description: t('toast.missingInfoDescription'),
        variant: 'destructive',
      });
      return;
    }

    const validation = validatePaymentAmount(parseFloat(paymentAmount), paymentCeiling);
    if (!validation.valid) {
      toast({
        title: t('toast.missingInfoTitle'),
        description: validation.message,
        variant: 'destructive',
      });
      return;
    }

    setLoading(true);

    try {
      const result = await submitInstruction();
      setReceipt({ result, loanId: selectedLoan });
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

  const handlePayClick = () => {
    if (!paymentMethod || loading || !selectedLoanDetails || !paymentAmount) return;
    if (paymentAmount && selectedLoanDetails) {
      const validation = validatePaymentAmount(parseFloat(paymentAmount), paymentCeiling);
      if (!validation.valid) {
        toast({
          title: t('toast.missingInfoTitle'),
          description: validation.message,
          variant: 'destructive',
        });
        return;
      }
    }
    if (paymentMethod === 'ips') {
      setIpsLoan(selectedLoanDetails);
    } else {
      handlePayment();
    }
  };

  // Distinguish "still loading" from "genuinely no loans" — otherwise the
  // empty state flashes while the query is in flight.
  if (rawLoans === undefined) {
    return (
      <DashboardLayout activeTab={activeTab} onTabChange={handleTabChange} title={t('title')}>
        <div className="flex items-center justify-center py-16">
          <Loader2
            className={cn('h-8 w-8 motion-safe:animate-spin', 'font-sans text-foreground')}
          />
        </div>
      </DashboardLayout>
    );
  }

  if (activeLoans.length === 0 && !ipsLoan && !receipt) {
    return (
      <DashboardLayout activeTab={activeTab} onTabChange={handleTabChange} title={t('title')}>
        <div className="max-w-2xl">
          <ThemedCard className="flex flex-col items-center justify-center py-12">
            <CreditCard className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className={cn('text-lg font-medium mb-2', 'font-sans text-foreground')}>
              {t('noActiveLoans.title')}
            </h3>
            <p className="text-muted-foreground text-center mb-4">
              {t('noActiveLoans.description')}
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              {applicationsEnabled && (
                <ThemedButton onClick={() => navigate('/loan-application')}>
                  {t('noActiveLoans.applyButton', 'Apply for a Loan')}
                </ThemedButton>
              )}
              <ThemedButton variant="outline" onClick={() => navigate('/dashboard')}>
                {t('noActiveLoans.returnButton')}
              </ThemedButton>
            </div>
          </ThemedCard>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout activeTab={activeTab} onTabChange={handleTabChange} title={t('title')}>
      <div className="max-w-4xl">
        <div className="mb-8">
          <h1 className={cn('text-3xl font-bold mb-2', 'font-sans text-foreground')}>
            {t('title')}
          </h1>
          {!receipt && <p className="text-muted-foreground">{t('subtitle')}</p>}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className={receipt ? 'mx-auto w-full max-w-xl lg:col-span-3' : 'lg:col-span-2'}>
            {receipt ? (
              <ThemedCard hoverEffect={false}>
                <PaymentInstructionReceipt
                  result={receipt.result}
                  loanId={receipt.loanId}
                  doneLabel={t('backToDashboard')}
                  onDone={() => navigate('/dashboard')}
                  onPayMore={() => setReceipt(null)}
                />
              </ThemedCard>
            ) : (
              <ThemedCard hoverEffect={false}>
                <div className="mb-6">
                  <h2 className={cn('text-xl font-bold', 'font-sans text-foreground')}>
                    {t('form.paymentDetails')}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {t('form.paymentDetailsSubtitle')}
                  </p>
                </div>

                <div className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="loan">{t('form.selectLoan')}</Label>
                    <Select
                      disabled={loading}
                      value={selectedLoan}
                      onValueChange={(value) => {
                        setSelectedLoan(value);
                        setPaymentAmount('');
                      }}
                    >
                      <SelectTrigger
                        id="loan"
                        className={cn(
                          'h-auto min-h-11 [&>span]:line-clamp-none [&>span]:min-w-0 rounded-xl border border-input bg-white text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-primary/20',
                          'font-sans text-foreground'
                        )}
                      >
                        <SelectValue placeholder={t('form.selectLoanPlaceholder')} />
                      </SelectTrigger>
                      <SelectContent className="w-[var(--radix-select-trigger-width)]">
                        {activeLoans.map((loan) => (
                          <SelectItem key={loan.id} value={loan.id}>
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
                      quote={payoffQuote}
                      onSelectPayoff={setPaymentAmount}
                    />
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="amount">{t('form.paymentAmount')}</Label>
                    <ThemedInput
                      id="amount"
                      inputMode="decimal"
                      step="0.01"
                      type="number"
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                      placeholder={t('form.enterAmount')}
                      aria-invalid={!amountValidation.valid}
                    />
                    {!amountValidation.valid && (
                      <p className="text-sm text-destructive" role="alert">
                        {amountValidation.message}
                      </p>
                    )}
                    {selectedLoanDetails && selectedLoanDetails.monthly_payment > 0 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setPaymentAmount(String(selectedLoanDetails.monthly_payment))
                        }
                        data-testid="payment-monthly-button"
                      >
                        {t('form.monthly', {
                          amount: formatNAD(selectedLoanDetails.monthly_payment),
                        })}
                      </Button>
                    )}
                  </div>

                  <PaymentMethodPicker options={options} loanId={selectedLoan} />
                </div>
              </ThemedCard>
            )}
          </div>

          {/* IPS Payment Modal */}
          {ipsLoan && (
            <IPSPaymentModal
              isOpen
              loan={ipsLoan}
              available={selectedLoanDetails?.id === ipsLoan.id && paymentMethod === 'ips'}
              amount={paymentAmount}
              onAmountChange={setPaymentAmount}
              outstandingBalance={
                selectedLoanDetails?.outstanding_balance ?? ipsLoan.outstanding_balance
              }
              monthlyPayment={selectedLoanDetails?.monthly_payment}
              onClose={(outcome) => {
                setIpsLoan(null);
                if (outcome !== 'cancelled' || !selectedLoanDetails) setPaymentAmount('');
                if (!selectedLoanDetails) setSelectedLoan('');
              }}
            />
          )}

          {!receipt && (
            <div className="space-y-6 lg:sticky lg:top-20 lg:self-start">
              <ThemedCard hoverEffect={false}>
                <h2 className="text-xl font-bold text-foreground">{t('summary.title')}</h2>
                {options.selected && (
                  <PaymentBreakdown
                    className="mt-4"
                    amount={parseFloat(paymentAmount) || 0}
                    fee={processingFee}
                    total={totalAmount}
                  />
                )}
                <Button
                  onClick={handlePayClick}
                  disabled={
                    loading ||
                    !paymentMethod ||
                    !paymentAmount ||
                    !selectedLoanDetails ||
                    processingFee === undefined
                  }
                  className="mt-4 h-auto min-h-11 w-full flex-wrap gap-x-2 gap-y-0 whitespace-normal px-3 py-2"
                  size="lg"
                  data-testid="payment-submit-button"
                >
                  {!options.selected ? (
                    t('actions.choose')
                  ) : loading ? (
                    t('recording')
                  ) : processingFee === undefined ? (
                    t('loadingFee')
                  ) : (
                    <>
                      <span>{t(`actions.${options.selected.action}`)}</span>
                      {paymentAmount && (
                        <span className="tabular-nums">{formatNAD(totalAmount)}</span>
                      )}
                    </>
                  )}
                </Button>
              </ThemedCard>

              {options.selected && (
                <ThemedCard hoverEffect={false} data-testid="payment-next-steps">
                  <h2 className="text-lg font-semibold text-foreground">{t('nextSteps.title')}</h2>
                  <div className="mt-2 space-y-3 text-sm">
                    <p>{t(`nextSteps.${options.selected.method}`)}</p>
                    <p>{t('nextSteps.balance')}</p>
                    {selfServiceEnabled && <p>{t('nextSteps.receipts')}</p>}
                  </div>
                </ThemedCard>
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
