import { PaymentStatusGlyph, StatusBadge } from '@/components/shared/StatusBadge';
import { repaymentMethods } from '@/lib/paymentMethods';
/**
 * Loan Details Page
 *
 * Displays detailed information about a specific loan with IPS payment option
 */

import DashboardLayout from '@/components/Layout/DashboardLayout';
import { LoanAgreementCard } from '@/components/agreement/LoanAgreementCard';
import { LoanDocumentsPanel } from '@/components/documents/LoanDocumentsPanel';
import { IPSHistoryList } from '@/components/ips/IPSHistoryList';
import { IPSPaymentModal } from '@/components/ips/IPSPaymentModal';
import { RepaymentSummary } from '@/components/payments/RepaymentSummary';
import { ThemedButton } from '@/components/ui/ThemedButton';
import { ThemedCard } from '@/components/ui/ThemedCard';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/useAuth';
import { useEntitlements } from '@/hooks/useEntitlements';
import { api } from '@/integrations/convex/api';
import { repaymentProgressPercent } from '@/lib/loanProgress';
import { cn } from '@/lib/utils';
import type { Id } from '@/types/convex';
import { formatNAD } from '@/utils/currency';
import { useQuery } from 'convex/react';
import {
  AlertCircle,
  CheckCircle,
  CreditCard,
  FileText,
  History,
  Loader2,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';

interface Loan {
  id: string;
  loanNumber?: string;
  user_id: string;
  amount: number;
  purpose: string;
  term_months: number;
  interest_rate: number;
  monthly_payment: number;
  total_repayment?: number;
  total_paid?: number;
  status: string;
  created_at: string;
  disbursed_at: string | null;
  settled_at: string | null;
}

interface Payment {
  id: string;
  amount: number;
  payment_method: string;
  status: string;
  paid_at: string;
  reference_number: string;
}

// Guards against empty strings and malformed timestamps rendering "Invalid Date"
function formatDateSafe(
  iso: string | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!iso) return 'N/A';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'N/A' : d.toLocaleDateString('en-ZA', options);
}

export default function LoanDetails() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const entitlements = useEntitlements();
  const methods = repaymentMethods(entitlements);
  const navigate = useNavigate();
  const paymentsEnabled = methods.length > 0;
  const ipsEnabled = methods.some(({ id }) => id === 'ips');
  const documentsEnabled = entitlements.hasFeature('clientDocuments');

  // Validate ID format before passing to Convex (prevents ArgumentValidationError on invalid URLs)
  const isValidConvexId = id ? /^[a-zA-Z0-9_-]{10,}$/.test(id) : false;

  // Convex reactive queries — skip if ID is missing or malformed
  const rawLoan = useQuery(
    api.loans.getLoan,
    isValidConvexId ? { loanId: id as Id<'loans'> } : 'skip'
  );
  const rawPayments = useQuery(
    api.payments.getPaymentsByLoan,
    isValidConvexId ? { loanId: id as Id<'loans'> } : 'skip'
  );

  const isActive = !!rawLoan && ['active', 'disbursed', 'funded'].includes(rawLoan.status);
  const hasBalance = isActive && (rawLoan.outstandingBalance ?? rawLoan.principal) > 0;
  const payoffQuote = useQuery(
    api.payments.getPayoffQuote,
    hasBalance ? { loanId: rawLoan._id } : 'skip'
  );

  // Map Convex loan document to Loan shape
  const loan: Loan | null = rawLoan
    ? {
        id: rawLoan._id,
        loanNumber: rawLoan.loanNumber,
        user_id: rawLoan.userId,
        amount: rawLoan.principal ?? rawLoan.amount ?? 0,
        purpose: rawLoan.purpose ?? '',
        term_months: rawLoan.termMonths ?? 0,
        interest_rate: rawLoan.interestRate ?? 0,
        monthly_payment: rawLoan.monthlyPayment ?? 0,
        total_repayment: rawLoan.totalRepayment,
        total_paid: rawLoan.totalPaid,
        status: rawLoan.status,
        created_at: rawLoan.createdAt ? new Date(rawLoan.createdAt).toISOString() : '',
        disbursed_at: rawLoan.disbursedAt ? new Date(rawLoan.disbursedAt).toISOString() : null,
        settled_at: rawLoan.completedAt ? new Date(rawLoan.completedAt).toISOString() : null,
      }
    : null;

  // Map Convex payment documents to Payment shape
  const payments: Payment[] = (rawPayments ?? []).map((p: any) => ({
    id: p._id,
    amount: p.amount ?? 0,
    payment_method: p.method ?? '',
    status: p.status ?? 'pending',
    paid_at: p.paymentDate
      ? new Date(p.paymentDate).toISOString()
      : p.createdAt
        ? new Date(p.createdAt).toISOString()
        : '',
    reference_number: p.referenceNumber ?? '',
  }));

  const loading = isValidConvexId && rawLoan === undefined;
  const [showIPSModal, setShowIPSModal] = useState(false);
  const [ipsAmount, setIpsAmount] = useState('');
  const [activeTab] = useState('loans');

  const handleTabChange = (tab: string) => {
    if (tab === 'loans') {
      navigate('/dashboard', { state: { tab: 'loans' } });
      return;
    }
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

  if (authLoading || loading) {
    return (
      <DashboardLayout activeTab={activeTab} onTabChange={handleTabChange} title="Loan Details">
        <div role="status" className="flex items-center justify-center py-16">
          <Loader2
            className="cn('h-8 w-8 motion-safe:animate-spin', 'font-sans text-[#274F35]')"
            aria-hidden
          />
          <span className="sr-only">Loading…</span>
        </div>
      </DashboardLayout>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (!loan || !rawLoan) {
    return (
      <DashboardLayout activeTab={activeTab} onTabChange={handleTabChange} title="Loan Details">
        <div className="max-w-4xl">
          <ThemedCard>
            <div className="flex flex-col items-center justify-center py-12">
              <AlertCircle className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className={cn('text-lg font-medium mb-2', 'font-sans text-[#274F35]')}>
                Loan Not Found
              </h3>
              <p className="text-muted-foreground text-center mb-4">
                The loan you're looking for doesn't exist or you don't have access to it.
              </p>
              <ThemedButton onClick={() => navigate('/dashboard')}>
                Return to Dashboard
              </ThemedButton>
            </div>
          </ThemedCard>
        </div>
      </DashboardLayout>
    );
  }

  const isSettled = loan.status === 'paid_off';
  const progressPercent = repaymentProgressPercent(rawLoan);
  // Early settlement can close a loan for less than its original schedule.
  const outstandingBalance = isSettled ? 0 : (rawLoan.outstandingBalance ?? loan.amount);
  const balanceLabel = isSettled ? 'Amount due' : 'Outstanding principal';
  const scheduledTotal =
    loan.total_repayment == null ? 'Unavailable' : formatNAD(loan.total_repayment);
  const paidTotal = loan.total_paid == null ? 'Unavailable' : formatNAD(loan.total_paid);

  return (
    <DashboardLayout activeTab={activeTab} onTabChange={handleTabChange} title="Loan Details">
      <div className="max-w-4xl">
        {id && (
          <div className="mb-6">
            <LoanAgreementCard loanId={id} />
          </div>
        )}
        <div className="mb-6">
          <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
            <div>
              <h1
                className={cn('text-3xl font-bold', 'font-sans text-[#274F35]')}
                data-testid="loan-amount"
              >
                {formatNAD(loan.amount)}
              </h1>
              <p className="text-muted-foreground">{loan.purpose}</p>
            </div>
            <StatusBadge
              kind="loan"
              status={loan.status}
              className="px-3 py-1 text-sm"
              data-testid="loan-status"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Progress Card */}
            <ThemedCard data-testid="loan-progress-card">
              <div className="mb-4">
                <h3 className={cn('text-lg font-bold', 'font-sans text-[#274F35]')}>
                  Payment Progress
                </h3>
              </div>
              <div className="space-y-4 tabular-nums">
                <div className="space-y-2">
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <span className="text-muted-foreground">
                      {loan.total_paid == null ? 'Total paid unavailable' : `${paidTotal} paid`}
                    </span>
                    <span className={cn('font-medium', 'font-sans text-[#274F35]')}>
                      {progressPercent}%
                    </span>
                  </div>
                  <Progress
                    value={progressPercent}
                    aria-label="Payment progress"
                    className="h-3"
                    indicatorClassName="motion-reduce:transition-none"
                    data-testid="payment-progress"
                  />
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <span className="text-muted-foreground">{balanceLabel}</span>
                    <span
                      className={cn('font-semibold', 'font-sans text-[#274F35]')}
                      data-testid="outstanding-balance"
                    >
                      {formatNAD(outstandingBalance)}
                    </span>
                  </div>
                </div>

                {isSettled && loan.settled_at && (
                  <div className="flex items-center gap-2 rounded-lg bg-muted p-3 text-foreground">
                    <CheckCircle className="h-5 w-5 shrink-0" aria-hidden />
                    <span className="text-sm font-medium" data-testid="loan-settled-on">
                      Settled on{' '}
                      {formatDateSafe(loan.settled_at, {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                        timeZone: 'Africa/Windhoek',
                      })}
                    </span>
                  </div>
                )}
              </div>
            </ThemedCard>

            {/* Loan Details */}
            <ThemedCard data-testid="loan-details-card">
              <div className="mb-4">
                <h3 className={cn('text-lg font-bold', 'font-sans text-[#274F35]')}>
                  Loan Details
                </h3>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Term</p>
                  <p className={cn('font-medium', 'font-sans text-[#274F35]')}>
                    {loan.term_months} months
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Interest Rate</p>
                  <p className={cn('font-medium', 'font-sans text-[#274F35]')}>
                    {loan.interest_rate}%
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Scheduled monthly payment</p>
                  <p
                    className={cn('font-medium', 'font-sans text-[#274F35]')}
                    data-testid="monthly-payment"
                  >
                    {formatNAD(loan.monthly_payment)}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Scheduled total</p>
                  <p className={cn('font-medium', 'font-sans text-[#274F35]')}>{scheduledTotal}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Disbursed</p>
                  <p className={cn('font-medium', 'font-sans text-[#274F35]')}>
                    {loan.disbursed_at ? formatDateSafe(loan.disbursed_at) : 'Pending'}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Created</p>
                  <p className={cn('font-medium', 'font-sans text-[#274F35]')}>
                    {formatDateSafe(loan.created_at)}
                  </p>
                </div>
              </div>
            </ThemedCard>

            {/* Tabs for History */}
            <Tabs defaultValue="payments" className="w-full">
              <TabsList
                className={cn(
                  'grid w-full bg-muted/50 p-1',
                  ipsEnabled && documentsEnabled
                    ? 'grid-cols-3'
                    : ipsEnabled || documentsEnabled
                      ? 'grid-cols-2'
                      : 'grid-cols-1'
                )}
              >
                <TabsTrigger value="payments" className="data-[state=active]:bg-background">
                  <History className="h-4 w-4 mr-2" />
                  Payments
                </TabsTrigger>
                {ipsEnabled && (
                  <TabsTrigger
                    value="ips"
                    className="data-[state=active]:bg-background"
                    data-testid="ips-history-tab"
                  >
                    <Zap className="h-4 w-4 mr-2" />
                    IPS
                  </TabsTrigger>
                )}
                {documentsEnabled && (
                  <TabsTrigger
                    value="documents"
                    className="data-[state=active]:bg-background"
                    data-testid="loan-documents-tab"
                  >
                    <FileText className="h-4 w-4 mr-2" />
                    Documents
                  </TabsTrigger>
                )}
              </TabsList>

              <TabsContent value="payments">
                <ThemedCard className="mt-4">
                  <div className="pt-2">
                    {payments.length > 0 ? (
                      <div className="space-y-3" data-testid="payments-list">
                        {payments.map((payment) => (
                          <div
                            key={payment.id}
                            className="flex items-center justify-between p-3 bg-muted/30 rounded-lg hover:bg-muted/50 transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <PaymentStatusGlyph status={payment.status} />
                              <div>
                                <p className={cn('font-medium', 'font-sans text-[#274F35]')}>
                                  {formatNAD(payment.amount)}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {payment.paid_at ? formatDateSafe(payment.paid_at) : 'Pending'}
                                </p>
                              </div>
                            </div>
                            <StatusBadge kind="payment" status={payment.status} />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                        <p>No payments yet</p>
                      </div>
                    )}
                  </div>
                </ThemedCard>
              </TabsContent>

              {ipsEnabled && (
                <TabsContent value="ips">
                  <ThemedCard className="mt-4">
                    <div className="pt-2" data-testid="ips-history">
                      <IPSHistoryList loanId={loan.id} />
                    </div>
                  </ThemedCard>
                </TabsContent>
              )}

              {documentsEnabled && (
                <TabsContent value="documents">
                  <ThemedCard className="mt-4">
                    <LoanDocumentsPanel loanId={loan.id} allowUpload loanStatus={loan.status} />
                  </ThemedCard>
                </TabsContent>
              )}
            </Tabs>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Quick Actions */}
            {paymentsEnabled && hasBalance && (
              <ThemedCard data-testid="quick-actions-card">
                <div className="mb-4">
                  <h3 className={cn('text-lg font-bold', 'font-sans text-[#274F35]')}>
                    Make a Payment
                  </h3>
                  <p className="text-sm text-muted-foreground">Review your repayment details</p>
                </div>
                <div className="space-y-3">
                  {ipsEnabled && (
                    <>
                      <ThemedButton
                        className="w-full gap-2"
                        onClick={() => setShowIPSModal(true)}
                        data-testid="ips-payment-button"
                      >
                        <Zap className="h-4 w-4" />
                        Pay with IPS
                      </ThemedButton>

                      <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                          <span className="w-full border-t border-border" />
                        </div>
                        <div className="relative flex justify-center text-xs uppercase">
                          <span className="bg-card px-2 text-muted-foreground">or</span>
                        </div>
                      </div>
                    </>
                  )}

                  <ThemedButton
                    variant="secondary"
                    className="w-full gap-2"
                    onClick={() => navigate('/payment')}
                    data-testid="other-payment-button"
                  >
                    <CreditCard className="h-4 w-4" />
                    {ipsEnabled ? 'Other payment methods' : 'Payment methods'}
                  </ThemedButton>
                </div>
              </ThemedCard>
            )}

            {/* Payment Summary */}
            <ThemedCard data-testid="loan-summary-card">
              <div className="mb-4">
                <h3 className={cn('text-lg font-bold', 'font-sans text-[#274F35]')}>Summary</h3>
              </div>
              <div className="space-y-3 tabular-nums">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="text-sm text-muted-foreground">Original principal</span>
                  <span className={cn('font-medium', 'font-sans text-[#274F35]')}>
                    {formatNAD(loan.amount)}
                  </span>
                </div>
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="text-sm text-muted-foreground">Scheduled interest</span>
                  <span className={cn('font-medium', 'font-sans text-[#274F35]')}>
                    {loan.total_repayment == null
                      ? 'Unavailable'
                      : formatNAD(loan.total_repayment - loan.amount)}
                  </span>
                </div>
                <Separator />
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="text-sm text-muted-foreground">Scheduled total</span>
                  <span className={cn('font-semibold', 'font-sans text-[#274F35]')}>
                    {scheduledTotal}
                  </span>
                </div>
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="text-sm text-muted-foreground">Total paid</span>
                  <span className="font-medium text-foreground" data-testid="loan-actual-paid">
                    {paidTotal}
                  </span>
                </div>
                <Separator />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{balanceLabel}</span>
                  <span
                    className="text-lg font-bold text-foreground"
                    data-testid="loan-summary-balance"
                  >
                    {formatNAD(outstandingBalance)}
                  </span>
                </div>
              </div>
            </ThemedCard>

            {hasBalance && (
              <RepaymentSummary
                loanId={loan.id}
                principal={outstandingBalance}
                quote={payoffQuote}
              />
            )}
          </div>
        </div>

        {/* IPS Payment Modal */}
        {ipsEnabled && (
          <IPSPaymentModal
            isOpen={showIPSModal}
            onClose={() => {
              setShowIPSModal(false);
              setIpsAmount('');
            }}
            amount={ipsAmount}
            onAmountChange={setIpsAmount}
            loan={loan}
            available={hasBalance}
            outstandingBalance={outstandingBalance}
            monthlyPayment={loan.monthly_payment}
          />
        )}
      </div>
    </DashboardLayout>
  );
}
