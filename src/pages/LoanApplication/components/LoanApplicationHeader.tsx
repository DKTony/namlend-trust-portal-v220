import { ThemedButton } from '@/components/ui/ThemedButton';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface LoanApplicationHeaderProps {
  step: number;
  submitting: boolean;
  onBack: () => void;
}

export default function LoanApplicationHeader({
  step,
  submitting,
  onBack,
}: LoanApplicationHeaderProps) {
  const { t } = useTranslation('loanApplication');
  const completed = step - 1;

  return (
    <div className="mb-8">
      <ThemedButton
        variant="ghost"
        onClick={onBack}
        className="mb-4 pl-0 hover:bg-transparent hover:text-primary justify-start"
      >
        <ArrowLeft className="h-4 w-4 mr-2" aria-hidden />
        {t('backToDashboard')}
      </ThemedButton>

      <h1 className={cn('text-3xl font-bold mb-2', 'font-sans text-foreground')}>{t('title')}</h1>
      <p className="text-muted-foreground">{t('subtitle')}</p>

      <div className="mt-6">
        <Progress
          value={completed}
          max={3}
          aria-label={t('steps.progressLabel')}
          aria-valuetext={t('steps.complete', { completed })}
          className="h-2"
          indicatorClassName="motion-reduce:transition-none"
        />
        <div className="flex justify-between text-sm text-muted-foreground mt-2">
          {/* Announced once per step change; the step heading receives focus. */}
          <span aria-live="polite" data-testid="loan-step-status">
            {t('steps.label', { step })}
          </span>
          <span>{submitting ? t('navigation.submitting') : t('steps.notSubmitted')}</span>
        </div>
      </div>
    </div>
  );
}
