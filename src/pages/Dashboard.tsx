import { PaymentStatusGlyph, StatusBadge } from '@/components/shared/StatusBadge';
import { BankingSection } from '@/components/BankingSection';
import ClientProfileDashboard from '@/components/ClientProfileDashboard';
import { SelfServicePortal } from '@/components/dashboards/SelfServicePortal';
import DashboardLayout from '@/components/Layout/DashboardLayout';
import PaymentModal from '@/components/modals/PaymentModal';
import StatCard from '@/components/shared/StatCard';
import { getEnabledClientNavItems, normalizeClientTab } from '@/config/clientNav';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ThemedBadge } from '@/components/ui/ThemedBadge';
import { ThemedButton } from '@/components/ui/ThemedButton';
import { ThemedCard } from '@/components/ui/ThemedCard';
import { LoanStatusTimeline } from '@/components/workflow/LoanStatusTimeline';
import { useIsMobile } from '@/hooks/use-mobile';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useKYCEligibility } from '@/hooks/useKYCEligibility';
import { api, type Id } from '@/integrations/convex/api';
import {
  applicationNextStep,
  applicationStatusLabel,
  buildApplicationTimeline,
} from '@/lib/applicationProgress';
import { repaymentProgressPercent } from '@/lib/loanProgress';
import { userFacingError } from '@/lib/mutationError';
import { cn } from '@/lib/utils';
import { monthlyPaidActivity } from '@/lib/paymentActivity';
import { formatNAD } from '@/utils/currency';
import { useMutation, useQuery } from 'convex/react';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle,
  CreditCard,
  DollarSign,
  FileText,
  Gauge,
  Loader2,
  Plus,
  Shield,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';

const RECENT_PAYMENT_LIMIT = 50;

export default function Dashboard() {
  const { user, loading: authLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const { trackAction } = useErrorHandler();
  const isMobile = useIsMobile();
  const { t } = useTranslation('dashboard');
  const { hasFeature, isLoading: entitlementsLoading } = useEntitlements();
  const clientMenuItems = useMemo(() => getEnabledClientNavItems(hasFeature), [hasFeature]);

  // Convex reactive queries — no as any (N2)
  const profile = useQuery(api.users.getMyProfile);
  const rawLoans = useQuery(api.loans.getMyLoans, {});
  const portfolioSummary = useQuery(api.loans.getMyPortfolioSummary, {});
  // Built from the loans themselves so each application follows its loan through
  // review, approval, agreement and payout.
  const rawApplications = useQuery(api.loans.getMyApplications, {});
  const submitDraftMutation = useMutation(api.loans.submitLoan);
  const [submittingDraftId, setSubmittingDraftId] = useState<string | null>(null);
  const rawPayments = useQuery(api.payments.getMyPayments, { limit: RECENT_PAYMENT_LIMIT });

  const loans = rawLoans ?? [];
  const payments = useMemo(() => rawPayments ?? [], [rawPayments]);

  const activeLoan = loans.find(
    (loan) =>
      ['active', 'disbursed', 'funded'].includes(loan.status) &&
      (loan.outstandingBalance ?? loan.principal) > 0
  );

  const applications = rawApplications ?? [];

  // UI State
  const location = useLocation();
  const [activeTab, setActiveTab] = useState(() => {
    return normalizeClientTab(location.state?.tab) ?? 'overview';
  });

  // Accept only entitled incoming tabs and fall back in catalogue order when the current tab
  // is disabled. External first-enabled surfaces redirect to their canonical route.
  useEffect(() => {
    if (entitlementsLoading) return;
    const incoming = normalizeClientTab(location.state?.tab);
    const requested = incoming ?? activeTab;
    const enabledRequested = clientMenuItems.find((item) => item.id === requested);
    const destination = enabledRequested ?? clientMenuItems[0];

    if (destination?.route) {
      navigate(destination.route, { replace: true });
      return;
    }
    if (destination && destination.id !== activeTab) {
      setActiveTab(destination.id);
    }
    if (incoming) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [
    activeTab,
    clientMenuItems,
    entitlementsLoading,
    location.pathname,
    location.state?.tab,
    navigate,
  ]);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  // Which loan the payment modal should open on (set by a loan card's button).
  const [paymentLoanId, setPaymentLoanId] = useState<string | undefined>();
  const openPaymentModal = (loanId?: string) => {
    setPaymentLoanId(loanId);
    setShowPaymentModal(true);
  };

  // Data is loading if any query hasn't returned yet
  const loading =
    profile === undefined ||
    rawLoans === undefined ||
    portfolioSummary === undefined ||
    entitlementsLoading;

  // KYC eligibility for status indicator
  const {
    eligibility,
    isEligible,
    verificationProgress,
    loading: eligibilityLoading,
  } = useKYCEligibility();

  // Chart period, driven by the header Select (6 months vs this year)
  const [chartPeriod, setChartPeriod] = useState<'6months' | 'year'>('6months');

  // Completed payments per month (pending instructions and failed/reversed payments excluded)
  const chartData = useMemo(
    () => monthlyPaidActivity(payments, chartPeriod),
    [payments, chartPeriod]
  );
  const chartTotal = chartData.reduce((sum, b) => sum + Math.round(b.amount * 100), 0) / 100;
  const maxChartAmount = Math.max(...chartData.map((b) => b.amount), 1);
  const hasChartData = chartData.some((b) => b.amount > 0);

  const nextPaymentDate = portfolioSummary?.nextInstallment
    ? new Date(portfolioSummary.nextInstallment.dueDate)
    : null;

  useEffect(() => {
    if (user) {
      trackAction('dashboard_load', { userId: user.id });
    }
  }, [user, trackAction]);

  // Convex useQuery stays undefined while the connection hangs — surface an
  // escape hatch instead of an indefinite spinner.
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  useEffect(() => {
    if (!loading) {
      setLoadTimedOut(false);
      return;
    }
    const timer = setTimeout(() => setLoadTimedOut(true), 12000);
    return () => clearTimeout(timer);
  }, [loading]);

  if (authLoading || loading) {
    return (
      <div className={cn('min-h-screen flex items-center justify-center px-4', 'bg-background')}>
        {loadTimedOut ? (
          <div className="text-center space-y-4 max-w-sm">
            <p className={cn('font-medium', 'font-sans text-foreground')}>
              This is taking longer than expected.
            </p>
            <p className="text-sm text-muted-foreground">
              Check your internet connection and try again.
            </p>
            <ThemedButton variant="primary" onClick={() => window.location.reload()}>
              Retry
            </ThemedButton>
          </div>
        ) : (
          <div role="status" className="flex flex-col items-center gap-3">
            <Loader2
              className={cn('h-8 w-8 motion-safe:animate-spin', 'font-sans text-foreground')}
              aria-hidden
            />
            <span className="sr-only">Loading your dashboard</span>
          </div>
        )}
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;

  // The application the overview card reports on: the newest one still in progress.
  const pendingApplication = applications.find((app) =>
    ['submitted', 'under_review', 'approved'].includes(app.status)
  );
  const pendingSteps = pendingApplication ? buildApplicationTimeline(pendingApplication, t) : [];
  const pendingProgress = pendingSteps.length
    ? Math.round((pendingSteps.filter((s) => s.complete).length / pendingSteps.length) * 100)
    : 0;

  const submitDraft = async (loanId: Id<'loans'>) => {
    setSubmittingDraftId(loanId);
    try {
      await submitDraftMutation({ loanId });
      toast({
        title: t('applications.next.submittedTitle'),
        description: t('applications.next.submittedDescription'),
      });
    } catch (error) {
      toast({
        title: t('applications.next.submitFailedTitle'),
        description: userFacingError(error, t('applications.next.submitFailedDescription')),
        variant: 'destructive',
      });
    } finally {
      setSubmittingDraftId(null);
    }
  };
  const activeMenuItem = clientMenuItems.find((item) => item.id === activeTab);

  const handleTabChange = (tab: string) => {
    const normalized = normalizeClientTab(tab);
    const destination = clientMenuItems.find((item) => item.id === normalized);
    if (!destination) return;
    if (destination.route) {
      navigate(destination.route);
      return;
    }
    setActiveTab(destination.id);
  };

  // Render Content based on Active Tab
  const renderContent = () => {
    switch (activeTab) {
      case 'overview':
        return (
          <div className="space-y-8 animate-in fade-in duration-500">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row justify-between md:items-end gap-4">
              <div>
                <h2
                  className={cn(
                    'text-3xl md:text-4xl font-extrabold tracking-tight',
                    'font-sans text-foreground'
                  )}
                >
                  {t('greeting', { name: profile?.fullName?.split(' ')[0] || 'Client' })}
                </h2>
                <p className="text-muted-foreground mt-2 text-base md:text-lg">{t('subtitle')}</p>
              </div>
              {hasFeature('clientApplications') && (
                <ThemedButton
                  onClick={() => navigate('/loan-application')}
                  variant="primary"
                  className="w-full md:w-auto rounded-full shadow-lg shadow-primary/20"
                >
                  <Plus size={20} /> <span className="md:inline">{t('newApplication')}</span>
                </ThemedButton>
              )}
            </div>

            {/* Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
              <StatCard
                label={t('stats.totalBalance')}
                value={formatNAD(portfolioSummary?.outstandingPrincipal ?? 0)}
                icon={Wallet}
                color="black"
              />
              <StatCard
                label={t('stats.creditScore')}
                value={(() => {
                  return portfolioSummary?.latestCreditScore ?? 'N/A';
                })()}
                subValue={(() => {
                  const score = portfolioSummary?.latestCreditScore;
                  if (!score) return '';
                  if (score >= 750) return 'Excellent';
                  if (score >= 670) return 'Good';
                  if (score >= 580) return 'Fair';
                  return 'Poor';
                })()}
                icon={Gauge}
                color="black"
              />
              <StatCard
                label={t('stats.nextPayment')}
                value={
                  nextPaymentDate
                    ? nextPaymentDate.toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })
                    : '--'
                }
                subValue={
                  portfolioSummary?.nextInstallment
                    ? formatNAD(portfolioSummary.nextInstallment.amountDue)
                    : ''
                }
                icon={Calendar}
                color="blue"
              />
            </div>

            {/* KYC Verification Status Card */}
            {!eligibilityLoading && !isEligible && (
              <ThemedCard className="border-yellow-500/20 bg-gradient-to-r from-yellow-500/5 to-transparent">
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-yellow-500/10 flex items-center justify-center">
                      <Shield className="h-6 w-6 text-yellow-500" />
                    </div>
                    <div>
                      <h3 className={cn('font-bold', 'font-sans text-foreground')}>
                        {t('kyc.completeVerification')}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {eligibility
                          ? t('kyc.docsVerified', {
                              verified: eligibility.verified_docs,
                              required: eligibility.required_docs,
                            })
                          : t('kyc.uploadDocuments')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 w-full md:w-auto">
                    {eligibility && (
                      <div className="flex-1 md:w-32">
                        <Progress
                          value={verificationProgress}
                          aria-label={t('kyc.progressLabel')}
                          className="h-2 bg-muted"
                        />
                        <p className="text-xs text-muted-foreground mt-1 text-center">
                          {verificationProgress}%
                        </p>
                      </div>
                    )}
                    {hasFeature('clientDocuments') && (
                      <ThemedButton
                        onClick={() => navigate('/kyc')}
                        variant="secondary"
                        className="whitespace-nowrap"
                      >
                        <FileText className="h-4 w-4 mr-2" />
                        {t('kyc.uploadButton')}
                      </ThemedButton>
                    )}
                  </div>
                </div>
              </ThemedCard>
            )}

            {/* KYC Verified Success Badge */}
            {!eligibilityLoading && isEligible && (
              <ThemedCard className="border-green-500/20 bg-gradient-to-r from-green-500/5 to-transparent">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    <div className="h-10 w-10 rounded-xl bg-green-500/10 flex items-center justify-center">
                      <CheckCircle className="h-5 w-5 text-green-500" />
                    </div>
                    <div>
                      <h3 className={cn('font-medium', 'font-sans text-foreground')}>
                        {t('kyc.verificationComplete')}
                      </h3>
                      <p className="text-sm text-muted-foreground">{t('kyc.creditReview')}</p>
                    </div>
                  </div>
                  <ThemedBadge className="bg-green-500/10 text-green-500 border-green-500/20">
                    {t('kyc.verified')}
                  </ThemedBadge>
                </div>
              </ThemedCard>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Main Chart Section */}
              <div className="lg:col-span-2">
                <ThemedCard className="h-full">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-2">
                    <div>
                      <h3
                        id="payment-activity-title"
                        className={cn('text-xl font-bold', 'font-sans text-foreground')}
                      >
                        {t('chart.title')}
                      </h3>
                      <p className="text-sm text-muted-foreground" data-testid="chart-total">
                        {rawPayments === undefined
                          ? t('chart.subtitle')
                          : t(
                              payments.length === RECENT_PAYMENT_LIMIT
                                ? 'chart.recentTotal'
                                : 'chart.total',
                              {
                                amount: formatNAD(chartTotal),
                                limit: RECENT_PAYMENT_LIMIT,
                              }
                            )}
                      </p>
                    </div>
                    <Select
                      value={chartPeriod}
                      onValueChange={(v) => setChartPeriod(v as '6months' | 'year')}
                    >
                      <SelectTrigger
                        aria-label={t('chart.periodLabel')}
                        className="w-auto h-8 text-sm font-medium bg-muted border-none text-foreground"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="6months">{t('chart.last6Months')}</SelectItem>
                        <SelectItem value="year">{t('chart.thisYear')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div
                    aria-busy={rawPayments === undefined}
                    className="h-48 sm:h-64 md:h-72 flex items-end justify-between gap-2 px-4 pb-4 pt-8 bg-gradient-to-b from-transparent to-primary/5 rounded-xl border-b border-l border-border/50"
                  >
                    {rawPayments === undefined ? (
                      <div className="flex h-full w-full items-end justify-between gap-2">
                        {[40, 65, 30, 80, 55, 70].map((h, i) => (
                          <div
                            key={i}
                            className="w-full max-w-[40px] rounded-t-lg bg-muted motion-safe:animate-pulse"
                            style={{ height: `${h}%` }}
                          />
                        ))}
                      </div>
                    ) : hasChartData ? (
                      chartData.map((item) => (
                        // Decorative: the same figures are in the table below for assistive tech.
                        <div
                          key={`${item.year}-${item.month}`}
                          aria-hidden
                          className="flex flex-col items-center gap-2 w-full group"
                        >
                          <div className="relative w-full flex items-end justify-center h-32 sm:h-48">
                            <div
                              className="w-full max-w-[40px] bg-primary/20 rounded-t-lg motion-safe:transition-colors group-hover:bg-primary/40 relative overflow-hidden"
                              style={{ height: `${(item.amount / maxChartAmount) * 100}%` }}
                            >
                              <div className="absolute bottom-0 left-0 w-full h-full bg-gradient-to-t from-primary/30 to-transparent" />
                            </div>
                            <div className="absolute -top-8 whitespace-nowrap opacity-0 group-hover:opacity-100 motion-safe:transition-opacity text-xs font-bold bg-foreground text-background px-2 py-1 rounded">
                              {formatNAD(item.amount)}
                            </div>
                          </div>
                          <span className="text-xs text-muted-foreground font-medium">
                            {item.label}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-center">
                        <TrendingUp className="h-8 w-8 text-muted-foreground/40" />
                        <p className="text-sm font-medium text-muted-foreground">
                          {t('chart.empty')}
                        </p>
                        {hasFeature('clientPayments') && (
                          <p className="text-xs text-muted-foreground">{t('chart.emptyHint')}</p>
                        )}
                      </div>
                    )}
                  </div>
                  {hasChartData && (
                    <table className="sr-only" aria-labelledby="payment-activity-title">
                      <thead>
                        <tr>
                          <th scope="col">{t('chart.month')}</th>
                          <th scope="col">{t('chart.paid')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {chartData.map((item) => (
                          <tr key={`${item.year}-${item.month}`}>
                            <th scope="row">{item.fullLabel}</th>
                            <td>{formatNAD(item.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </ThemedCard>
              </div>

              {/* Side Action Panel */}
              <div className="space-y-6">
                {hasFeature('clientApplications') && rawApplications && (
                  <div className="rounded-2xl bg-primary p-8 text-primary-foreground shadow-lg">
                    <h3 className="text-lg font-bold mb-2">
                      {pendingApplication ? t('needFunds.processing') : t('needFunds.title')}
                    </h3>
                    <p className="text-sm mb-6 leading-relaxed">
                      {pendingApplication ? t('needFunds.track') : t('needFunds.description')}
                    </p>

                    {pendingApplication ? (
                      <button
                        type="button"
                        onClick={() => handleTabChange('applications')}
                        className="w-full text-left p-4 rounded-2xl border border-primary-foreground/40 hover:border-primary-foreground"
                      >
                        <div className="flex flex-wrap justify-between items-center mb-2 gap-3">
                          <span className="text-xs font-bold uppercase tracking-wider">
                            {applicationStatusLabel(pendingApplication, t)}
                          </span>
                          <span
                            className="font-bold tabular-nums text-right"
                            title={formatNAD(pendingApplication.principal)}
                          >
                            {formatNAD(pendingApplication.principal)}
                          </span>
                        </div>
                        <Progress
                          value={pendingProgress}
                          aria-label={t('applications.progressLabel')}
                          className="h-1.5 bg-primary-foreground/20"
                          indicatorClassName="bg-primary-foreground"
                        />
                      </button>
                    ) : (
                      <ThemedButton
                        variant="secondary"
                        onClick={() => navigate('/loan-application')}
                        className="w-full bg-background text-primary hover:bg-muted font-bold"
                      >
                        {t('needFunds.applyNow')} <ArrowUpRight size={16} />
                      </ThemedButton>
                    )}
                  </div>
                )}

                <ThemedCard>
                  <h3 className={cn('text-lg font-bold mb-4', 'font-sans text-foreground')}>
                    {t('quickActions.title')}
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    {!entitlementsLoading && hasFeature('clientPayments') && (
                      <ThemedButton
                        variant="ghost"
                        onClick={() => openPaymentModal()}
                        disabled={!activeLoan}
                        className="h-auto p-4 flex flex-col items-center justify-center gap-2 bg-muted hover:bg-muted/80"
                      >
                        <Wallet className="text-muted-foreground" size={24} />
                        <span className="text-xs font-medium text-foreground">
                          {t('quickActions.makePayment')}
                        </span>
                      </ThemedButton>
                    )}
                    {hasFeature('clientDocuments') && (
                      <ThemedButton
                        variant="ghost"
                        onClick={() => navigate('/kyc')}
                        className="h-auto p-4 flex flex-col items-center justify-center gap-2 bg-muted hover:bg-muted/80"
                      >
                        <FileText className="text-muted-foreground" size={24} />
                        <span className="text-xs font-medium text-foreground">
                          {t('quickActions.documents')}
                        </span>
                      </ThemedButton>
                    )}
                  </div>
                </ThemedCard>
              </div>
            </div>
          </div>
        );

      case 'loans':
        return (
          <div className="space-y-6">
            <h2 className={cn('text-2xl font-bold', 'font-sans text-foreground')}>
              {t('loans.title')}
            </h2>
            {loans.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {loans.map((loan) => {
                  const loanKey = loan.id ?? loan._id;
                  const isSettled = loan.status === 'paid_off';
                  const isActive = ['active', 'disbursed', 'funded'].includes(loan.status);
                  const progressPercent = repaymentProgressPercent(loan);
                  const outstandingBalance = isSettled
                    ? 0
                    : (loan.outstandingBalance ?? loan.principal);
                  const canPay =
                    isActive &&
                    outstandingBalance > 0 &&
                    !entitlementsLoading &&
                    hasFeature('clientPayments');
                  const scheduledTotal =
                    loan.totalRepayment == null
                      ? t('loans.unavailable')
                      : formatNAD(loan.totalRepayment);

                  return (
                    <ThemedCard
                      key={loanKey}
                      className={cn('tabular-nums', isSettled && 'border-border bg-muted/50')}
                    >
                      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className={cn('text-xl font-bold', 'font-sans text-foreground')}>
                            {formatNAD(loan.principal)}
                          </h3>
                          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                            {loan.purpose}
                          </p>
                        </div>
                        <StatusBadge kind="loan" status={loan.status} />
                      </div>

                      <div className="space-y-4">
                        {/* Progress Bar for Active Loans */}
                        {(isActive || isSettled) && (
                          <div className="space-y-2">
                            <div className="flex justify-between text-xs">
                              <span className="text-muted-foreground">
                                {t('loans.paymentProgress')}
                              </span>
                              <span className="font-medium text-foreground">
                                {progressPercent}%
                              </span>
                            </div>
                            <Progress
                              value={progressPercent}
                              aria-label={t('loans.paymentProgress')}
                              className="h-2"
                              indicatorClassName="motion-reduce:transition-none"
                            />
                            <p className="flex flex-wrap justify-between gap-1 text-sm text-muted-foreground">
                              {isSettled ? t('loans.amountDue') : t('loans.outstanding')}
                              <span
                                className="font-semibold text-foreground"
                                data-testid={`loan-card-balance-${loanKey}`}
                              >
                                {formatNAD(outstandingBalance)}
                              </span>
                            </p>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-4 text-sm text-muted-foreground">
                          <div>
                            <p className="text-muted-foreground text-xs">{t('loans.term')}</p>
                            <p className="font-medium text-foreground">
                              {t('loans.termValue', { months: loan.termMonths })}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground text-xs">{t('loans.rate')}</p>
                            <p className="font-medium text-foreground">
                              {t('loans.rateValue', { rate: loan.interestRate })}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground text-xs">
                              {isSettled ? t('loans.scheduledTotal') : t('loans.monthly')}
                            </p>
                            <p className="font-medium text-foreground">
                              {isSettled ? scheduledTotal : formatNAD(loan.monthlyPayment ?? 0)}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground text-xs">
                              {isSettled ? t('loans.totalPaid') : t('loans.scheduledTotal')}
                            </p>
                            <p className="font-medium text-foreground">
                              {isSettled
                                ? loan.totalPaid == null
                                  ? t('loans.unavailable')
                                  : formatNAD(loan.totalPaid)
                                : scheduledTotal}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-2">
                          <ThemedButton
                            className="w-full"
                            variant="secondary"
                            onClick={() => navigate(`/loans/${loanKey}`)}
                            data-testid={`view-loan-${loanKey}`}
                          >
                            <FileText className="h-4 w-4 mr-2" />
                            View details
                          </ThemedButton>
                          {canPay && (
                            <ThemedButton
                              className="w-full"
                              variant="secondary"
                              onClick={() => openPaymentModal(String(loanKey))}
                            >
                              <DollarSign className="h-4 w-4 mr-2" />
                              {t('loans.makePayment')}
                            </ThemedButton>
                          )}
                        </div>

                        {isSettled && loan.completedAt && (
                          <p className="text-center text-sm text-foreground">
                            {t('loans.settledOn', {
                              date: new Date(loan.completedAt).toLocaleDateString('en-ZA', {
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                                timeZone: 'Africa/Windhoek',
                              }),
                            })}
                          </p>
                        )}
                      </div>
                    </ThemedCard>
                  );
                })}
              </div>
            ) : (
              <ThemedCard className="text-center py-12">
                <CreditCard className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className={cn('text-lg font-semibold', 'font-sans text-foreground')}>
                  {t('loans.noLoansTitle')}
                </h3>
                <p className="text-muted-foreground mb-4">{t('loans.noLoansDescription')}</p>
                {hasFeature('clientApplications') && (
                  <ThemedButton onClick={() => navigate('/loan-application')}>
                    {t('loans.applyForLoan')}
                  </ThemedButton>
                )}
              </ThemedCard>
            )}
          </div>
        );

      case 'applications':
        return (
          <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className={cn('text-2xl font-bold', 'font-sans text-foreground')}>
                {t('applications.title')}
              </h2>
              <ThemedButton
                onClick={() => navigate('/loan-application')}
                variant="secondary"
                className="rounded-full"
              >
                <Plus size={16} className="mr-2" /> {t('applications.newApplication')}
              </ThemedButton>
            </div>

            <div className="space-y-4">
              {applications.map((application) => {
                const next = applicationNextStep(application);
                return (
                  <ThemedCard key={application.loanId} data-testid="application-card">
                    <div className="flex flex-col md:flex-row justify-between md:items-start gap-4 mb-6">
                      <div>
                        <h3 className={cn('text-lg font-bold', 'font-sans text-foreground')}>
                          {formatNAD(application.principal)}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          {[
                            application.loanNumber,
                            application.purpose,
                            t('loans.termValue', { months: application.termMonths }),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <ThemedBadge className="w-fit">
                        {applicationStatusLabel(application, t)}
                      </ThemedBadge>
                    </div>

                    <div className="mt-4 pt-4 border-t border-border">
                      <LoanStatusTimeline
                        steps={buildApplicationTimeline(application, t)}
                        orientation={isMobile ? 'vertical' : 'horizontal'}
                      />
                    </div>

                    <div
                      className="mt-4 flex flex-col gap-3 rounded-xl bg-muted/50 p-4 sm:flex-row sm:items-center sm:justify-between"
                      data-testid="application-next-step"
                    >
                      <p className="text-sm text-foreground">
                        {next.kind === 'wait'
                          ? t(`applications.next.wait_${next.reason}`)
                          : next.kind === 'rejected'
                            ? next.reason
                              ? t('applications.next.rejectedWithReason', { reason: next.reason })
                              : t('applications.next.rejected')
                            : t(`applications.next.${next.kind}`)}
                      </p>
                      {next.kind === 'submit_draft' && (
                        <ThemedButton
                          className="shrink-0 rounded-full"
                          disabled={submittingDraftId === application.loanId}
                          onClick={() => submitDraft(application.loanId)}
                        >
                          {submittingDraftId === application.loanId && (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden />
                          )}
                          {t('applications.next.submitDraftAction')}
                        </ThemedButton>
                      )}
                      {next.kind === 'accept_agreement' && (
                        <ThemedButton
                          className="shrink-0 rounded-full"
                          onClick={() => navigate(next.href)}
                        >
                          {t('applications.next.acceptAgreementAction')}
                        </ThemedButton>
                      )}
                      {next.kind === 'funded' && (
                        <ThemedButton
                          variant="secondary"
                          className="shrink-0 rounded-full"
                          onClick={() => navigate(`/loans/${application.loanId}`)}
                        >
                          {t('applications.next.viewLoanAction')}
                        </ThemedButton>
                      )}
                    </div>
                  </ThemedCard>
                );
              })}

              {applications.length === 0 && (
                <ThemedCard className="text-center py-12">
                  <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className={cn('text-lg font-semibold', 'font-sans text-foreground')}>
                    {t('applications.noPendingTitle')}
                  </h3>
                  <ThemedButton
                    onClick={() => navigate('/loan-application')}
                    className="mt-4 rounded-full"
                  >
                    {t('applications.startApplication')}
                  </ThemedButton>
                </ThemedCard>
              )}
            </div>
          </div>
        );

      case 'payments':
        return (
          <div className="space-y-6">
            <h2 className={cn('text-2xl font-bold', 'font-sans text-foreground')}>
              {t('payments.title')}
            </h2>
            <ThemedCard className="overflow-hidden p-0">
              {payments.length > 0 ? (
                <div className="divide-y divide-border">
                  {payments.map((payment) => (
                    <div
                      key={payment._id}
                      className="flex flex-col gap-3 p-4 hover:bg-muted/50 transition-colors sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-4">
                        <PaymentStatusGlyph status={payment.status} />
                        <div>
                          <p className="font-semibold text-foreground">
                            {formatNAD(payment.amount)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(
                              payment.paymentDate ?? payment.createdAt
                            ).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <StatusBadge kind="payment" status={payment.status} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-12 text-center text-muted-foreground">
                  {t('payments.noPayments')}
                </div>
              )}
            </ThemedCard>
          </div>
        );

      case 'banking':
        return <BankingSection />;

      case 'self-service':
        return <SelfServicePortal />;

      case 'profile':
        return <ClientProfileDashboard />;

      default:
        // The entitlement-normalization effect selects the first enabled catalogue item.
        return null;
    }
  };

  return (
    <DashboardLayout
      activeTab={activeTab}
      onTabChange={handleTabChange}
      variant="client"
      menuItems={[...clientMenuItems]}
      userName={profile?.fullName ?? (profile?.email ? profile.email.split('@')[0] : undefined)}
    >
      {clientMenuItems.length === 0 ? (
        <ThemedCard
          className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-4 text-center"
          data-testid="no-client-features"
        >
          <Shield className="h-12 w-12 text-muted-foreground" />
          <div>
            <h2 className="font-sans text-2xl font-bold text-foreground">No features available</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Your organisation has not enabled any Client Portal features. Contact support for help
              or sign out of this account.
            </p>
          </div>
          <ThemedButton variant="secondary" onClick={() => void signOut()}>
            Sign out
          </ThemedButton>
        </ThemedCard>
      ) : !activeMenuItem ? (
        <div
          className="flex min-h-[50vh] items-center justify-center"
          data-testid="client-feature-fallback-loading"
        >
          <Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading feature" />
        </div>
      ) : (
        <>
          <div className="relative z-10">{renderContent()}</div>

          {!entitlementsLoading && hasFeature('clientPayments') && (
            <PaymentModal
              isOpen={showPaymentModal}
              onClose={() => setShowPaymentModal(false)}
              userId={user?.id || ''}
              initialLoanId={paymentLoanId}
            />
          )}
        </>
      )}
    </DashboardLayout>
  );
}
