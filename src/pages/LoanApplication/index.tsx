import DashboardLayout from '@/components/Layout/DashboardLayout';
import { ThemedButton } from '@/components/ui/ThemedButton';
import { ThemedCard } from '@/components/ui/ThemedCard';
import { APR_LIMIT, isValidAPR } from '@/constants/regulatory';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { useKYCEligibility } from '@/hooks/useKYCEligibility';
import { useLoanForm } from '@/hooks/useLoanForm';
import { api } from '@/integrations/convex/api';
import { userFacingError } from '@/lib/mutationError';
import { cn } from '@/lib/utils';
import { useMutation as useConvexMutation } from 'convex/react';
import { Calculator, DollarSign, FileText, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate } from 'react-router-dom';
import KYCEligibilityGate from './components/KYCEligibilityGate';
import LoanApplicationHeader from './components/LoanApplicationHeader';
import LoanSummaryPanel from './components/LoanSummaryPanel';
import FinancialInfoStep from './steps/FinancialInfoStep';
import LoanDetailsStep from './steps/LoanDetailsStep';
import ReviewSubmitStep from './steps/ReviewSubmitStep';
import { isLoanAmountValid } from './loanLimits';

export default function LoanApplication() {
  const { t } = useTranslation('loanApplication');
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const heading = useRef<HTMLHeadingElement>(null);
  const [activeTab] = useState('applications');

  const handleTabChange = (tab: string) => {
    if (tab === 'applications') return;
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
  const [loading, setLoading] = useState(false);
  // One atomic call: if submission fails, nothing is left behind to retry into a duplicate.
  const applyForLoanMutation = useConvexMutation(api.loans.applyForLoan);

  // KYC eligibility check - gates loan application
  const {
    eligibility,
    loading: eligibilityLoading,
    isEligible,
    verificationProgress,
  } = useKYCEligibility();

  // Loan form state and logic
  const { formData, loanDetails, userProfile, hasProfileIncome, handleFormChange } = useLoanForm(
    user?.id
  );

  // On every step change, start the new step at its heading. Next and Submit share a
  // position, so focus must not stay on the action that sends the application, and
  // Previous is disabled on step 1, which would otherwise drop focus to the page.
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    heading.current?.focus();
  }, [step]);

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  // Show loading state while checking eligibility
  if (eligibilityLoading) {
    return (
      <DashboardLayout activeTab={activeTab} onTabChange={handleTabChange} title={t('title')}>
        <div className="flex flex-col items-center justify-center py-16">
          <Loader2
            className={cn('h-8 w-8 motion-safe:animate-spin mb-4', 'font-sans text-foreground')}
          />
          <p className="text-muted-foreground">{t('checkingEligibility')}</p>
        </div>
      </DashboardLayout>
    );
  }

  const handleSubmit = async () => {
    // Enhanced authentication validation
    if (!user) {
      toast({
        title: t('toast.authRequiredTitle'),
        description: t('toast.authRequiredDescription'),
        variant: 'destructive',
      });
      return;
    }

    if (!user.id) {
      toast({
        title: t('toast.authErrorTitle'),
        description: t('toast.authErrorDescription'),
        variant: 'destructive',
      });
      return;
    }

    setLoading(true);

    try {
      // Validate APR before submission
      if (!isValidAPR(loanDetails.interestRate)) {
        toast({
          title: t('toast.invalidRateTitle'),
          description: t('toast.invalidRateDescription', { limit: APR_LIMIT }),
          variant: 'destructive',
        });
        setLoading(false);
        return;
      }

      const monthlyIncome = parseFloat(formData.monthly_income) || 0;
      const existingDebt = parseFloat(formData.existing_debt || '0');
      const monthlyExpenses = parseFloat(formData.monthly_expenses || '0');

      // Creates and submits the loan in one transaction. Submission schedules credit
      // scoring server-side, which opens the approval request.
      await applyForLoanMutation({
        principal: loanDetails.amount,
        interestRate: loanDetails.interestRate,
        termMonths: loanDetails.term,
        purpose: formData.purpose,
        monthlyPayment: loanDetails.monthlyPayment,
        monthlyIncome,
        monthlyExpenses,
        existingDebt,
      });

      toast({
        title: t('toast.submittedTitle'),
        description: t('toast.submittedDescription'),
      });

      navigate('/dashboard');
    } catch (error) {
      // The server's own wording for policy, KYC and validation failures; a generic
      // message for anything unexpected (which is also safe to retry).
      toast({
        title: t('toast.failedTitle'),
        description: userFacingError(error, t('toast.failedDescription')),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  // Gate the Next button on validity, not just presence, so invalid data
  // can't ride through to a server-side rejection with a cryptic message.
  const isStepValid = (currentStep: number): boolean => {
    if (currentStep === 1) {
      return (
        isLoanAmountValid(Number(formData.amount)) &&
        Boolean(formData.term) &&
        Boolean(formData.purpose)
      );
    }
    if (currentStep === 2) {
      if (!formData.employment_status) return false;
      if (hasProfileIncome) return true;
      const income = Number(formData.monthly_income);
      return Number.isFinite(income) && income > 0;
    }
    return true;
  };

  return (
    <DashboardLayout activeTab={activeTab} onTabChange={handleTabChange} title={t('title')}>
      <div className="max-w-4xl">
        <LoanApplicationHeader
          step={step}
          submitting={loading}
          onBack={() => navigate('/dashboard')}
        />

        {/* KYC Eligibility Gate - Hard Block */}
        {!isEligible && (
          <KYCEligibilityGate
            eligibility={eligibility}
            verificationProgress={verificationProgress}
          />
        )}

        {/* Loan Application Form - Only shown when eligible */}
        {isEligible && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className={step === 3 ? 'lg:col-span-3' : 'lg:col-span-2'}>
              <ThemedCard hoverEffect={false}>
                <div className="mb-6">
                  <h2
                    ref={heading}
                    tabIndex={-1}
                    className="flex scroll-mt-20 items-center gap-2 text-xl font-bold text-foreground outline-none"
                  >
                    {step === 1 && <Calculator className="h-5 w-5" />}
                    {step === 2 && <FileText className="h-5 w-5" />}
                    {step === 3 && <DollarSign className="h-5 w-5" />}

                    {step === 1 && t('steps.loanDetails')}
                    {step === 2 && t('steps.financialInfo')}
                    {step === 3 && t('steps.reviewSubmit')}
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    {step === 1 && t('steps.loanDetailsSubtitle')}
                    {step === 2 && t('steps.financialInfoSubtitle')}
                    {step === 3 && t('steps.reviewSubmitSubtitle')}
                  </p>
                </div>

                <div className="space-y-6">
                  {step === 1 && (
                    <LoanDetailsStep formData={formData} onFormChange={handleFormChange} />
                  )}

                  {step === 2 && (
                    <FinancialInfoStep
                      formData={formData}
                      onFormChange={handleFormChange}
                      hasProfileIncome={hasProfileIncome}
                      userProfile={userProfile}
                    />
                  )}

                  {step === 3 && <ReviewSubmitStep formData={formData} loanDetails={loanDetails} />}

                  <div className="flex flex-wrap justify-between gap-2">
                    <ThemedButton
                      variant="secondary"
                      onClick={() => setStep(step - 1)}
                      disabled={step === 1}
                      data-testid="loan-prev-button"
                    >
                      {t('navigation.previous')}
                    </ThemedButton>

                    {step < 3 ? (
                      <ThemedButton
                        onClick={() => setStep(step + 1)}
                        disabled={!isStepValid(step)}
                        data-testid="loan-next-button"
                      >
                        {t('navigation.next')}
                      </ThemedButton>
                    ) : (
                      <ThemedButton
                        onClick={handleSubmit}
                        disabled={loading}
                        data-testid="loan-submit-button"
                      >
                        {loading ? t('navigation.submitting') : t('navigation.submit')}
                      </ThemedButton>
                    )}
                  </div>
                </div>
              </ThemedCard>
            </div>

            {step < 3 && <LoanSummaryPanel loanDetails={loanDetails} />}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
