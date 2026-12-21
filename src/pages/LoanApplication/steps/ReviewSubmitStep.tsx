import { PolicyContact } from '@/components/shared/PolicyContact';
import { useBrandingSafe } from '@/context/BrandingContext';
import type { LoanDetails, LoanFormData } from '@/hooks/useLoanForm';
import { formatNAD } from '@/utils/currency';
import { useTranslation } from 'react-i18next';

interface ReviewSubmitStepProps {
  formData: LoanFormData;
  loanDetails: LoanDetails;
}

function ReviewRow({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium [overflow-wrap:anywhere]" data-testid={testId}>
        {value}
      </dd>
    </div>
  );
}

export default function ReviewSubmitStep({ formData, loanDetails }: ReviewSubmitStepProps) {
  const { t } = useTranslation('loanApplication');
  const { config, loading, error } = useBrandingSafe();
  const money = (value: number) =>
    Number.isFinite(value) ? formatNAD(value) : t('reviewStep.unavailable');
  const employment = formData.employment_status;
  const employmentKey =
    employment === 'self-employed'
      ? 'selfEmployed'
      : employment === 'part-time'
        ? 'partTime'
        : employment;
  // Mirror the existing submission defaults for the two optional amounts.
  const expenses = parseFloat(formData.monthly_expenses || '0');
  const debt = parseFloat(formData.existing_debt || '0');

  return (
    <div className="space-y-5 text-sm tabular-nums text-foreground" data-testid="loan-review">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5">
          <section>
            <h3 className="mb-3 text-base font-semibold">{t('reviewStep.loanDetails')}</h3>
            <dl className="space-y-2">
              <ReviewRow
                label={t('loanDetailsStep.purpose')}
                value={t(`loanDetailsStep.purposes.${formData.purpose}`, {
                  defaultValue: formData.purpose,
                })}
              />
              <ReviewRow
                label={t('reviewStep.term')}
                value={t('loanDetailsStep.termMonths', { count: loanDetails.term })}
              />
              <ReviewRow
                label={t('summary.interestRate')}
                value={t('summary.interestRateValue', { rate: loanDetails.interestRate })}
              />
            </dl>
          </section>
          <section className="border-t border-border pt-4">
            <h3 className="mb-3 text-base font-semibold">{t('reviewStep.financialSummary')}</h3>
            <dl className="space-y-2">
              <ReviewRow
                label={t('reviewStep.employment')}
                value={t(`financialStep.employmentOptions.${employmentKey}`, {
                  defaultValue: employment,
                })}
              />
              <ReviewRow
                label={t('reviewStep.monthlyIncome')}
                value={money(parseFloat(formData.monthly_income))}
              />
              <ReviewRow
                label={t('reviewStep.monthlyExpenses')}
                value={money(expenses)}
                testId="loan-review-expenses"
              />
              <ReviewRow
                label={t('reviewStep.existingDebt')}
                value={money(debt)}
                testId="loan-review-debt"
              />
            </dl>
            {(!formData.monthly_expenses || !formData.existing_debt) && (
              <p className="mt-3 text-sm text-muted-foreground">
                {t('reviewStep.blankAmounts', { zero: formatNAD(0) })}
              </p>
            )}
          </section>
        </div>

        <section className="self-start space-y-4 rounded-xl border border-border bg-muted/50 p-4 sm:p-5">
          <h3 className="text-base font-semibold">{t('reviewStep.estimate')}</h3>
          <dl className="space-y-3">
            <ReviewRow label={t('summary.loanAmount')} value={money(loanDetails.amount)} />
            <ReviewRow
              label={t('reviewStep.interest')}
              value={money(loanDetails.totalRepayment - loanDetails.amount)}
              testId="loan-review-interest"
            />
            <ReviewRow
              label={t('summary.monthlyPayment')}
              value={money(loanDetails.monthlyPayment)}
              testId="loan-review-monthly"
            />
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-border pt-3 font-semibold">
              <dt>{t('summary.totalRepayment')}</dt>
              <dd className="text-xl" data-testid="loan-review-total">
                {money(loanDetails.totalRepayment)}
              </dd>
            </div>
          </dl>
          <p className="text-sm text-muted-foreground" data-testid="loan-review-fees">
            {t('reviewStep.fees')}
          </p>
        </section>
      </div>
      <section className="border-t border-border pt-4">
        <h3 className="mb-2 text-base font-semibold">{t('reviewStep.policies')}</h3>
        <PolicyContact contact={loading || error ? undefined : config.general} />
        <p className="mt-2 text-muted-foreground">{t('reviewStep.verificationNotice')}</p>
      </section>
    </div>
  );
}
