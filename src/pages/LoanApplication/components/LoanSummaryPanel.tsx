import { ThemedCard } from '@/components/ui/ThemedCard';
import type { LoanDetails } from '@/hooks/useLoanForm';
import { formatNAD } from '@/utils/currency';
import { Calculator, ClipboardList } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface LoanSummaryPanelProps {
  loanDetails: LoanDetails;
}

export default function LoanSummaryPanel({ loanDetails }: LoanSummaryPanelProps) {
  const { t } = useTranslation('loanApplication');

  return (
    <div className="space-y-6">
      <ThemedCard hoverEffect={false}>
        <div className="mb-4">
          <h2 className="text-lg font-bold flex items-center gap-2 text-foreground">
            <Calculator className="h-5 w-5" aria-hidden />
            {t('summary.title')}
          </h2>
        </div>
        <div>
          {loanDetails.amount > 0 ? (
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">{t('summary.loanAmount')}</span>
                <span className="font-medium">{formatNAD(loanDetails.amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">{t('summary.monthlyPayment')}</span>
                <span className="font-medium">{formatNAD(loanDetails.monthlyPayment)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">{t('summary.totalRepayment')}</span>
                <span className="font-medium">{formatNAD(loanDetails.totalRepayment)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-muted-foreground">{t('summary.interestRate')}</span>
                <span className="font-medium">
                  {t('summary.interestRateValue', { rate: loanDetails.interestRate })}
                </span>
              </div>
              <p className="text-sm text-muted-foreground" data-testid="loan-summary-fees">
                {t('summary.fees')}
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t('summary.emptyState')}</p>
          )}
        </div>
      </ThemedCard>

      <ThemedCard hoverEffect={false}>
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-foreground">
          <ClipboardList className="h-5 w-5 shrink-0" aria-hidden />
          {t('afterSubmission.title')}
        </h2>
        <div className="space-y-3 text-sm text-muted-foreground">
          <p>{t('afterSubmission.review')}</p>
          <p>{t('afterSubmission.track')}</p>
        </div>
      </ThemedCard>
    </div>
  );
}
