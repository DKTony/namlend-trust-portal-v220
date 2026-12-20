import { ThemedInput } from '@/components/ui/ThemedInput';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { LoanFormData } from '@/hooks/useLoanForm';
import { cn } from '@/lib/utils';
import { formatNAD } from '@/utils/currency';
import { useTranslation } from 'react-i18next';

interface UserProfile {
  monthly_income: number | null;
  employment_status: string | null;
  credit_score: number | null;
}

interface FinancialInfoStepProps {
  formData: LoanFormData;
  onFormChange: (field: string, value: string) => void;
  hasProfileIncome: boolean;
  userProfile: UserProfile | null;
}

export default function FinancialInfoStep({
  formData,
  onFormChange,
  hasProfileIncome,
  userProfile,
}: FinancialInfoStepProps) {
  const { t } = useTranslation('loanApplication');

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="employment">{t('financialStep.employmentStatus')}</Label>
        <Select
          value={formData.employment_status}
          onValueChange={(value) => onFormChange('employment_status', value)}
        >
          <SelectTrigger
            id="employment"
            data-testid="employment-select"
            className={cn(
              'rounded-xl border border-input bg-white text-[#274F35] placeholder:text-muted-foreground focus:border-[#3F713E] focus:ring-[#3F713E]/20',
              'font-sans text-[#274F35]'
            )}
          >
            <SelectValue placeholder={t('financialStep.employmentPlaceholder')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="employed">
              {t('financialStep.employmentOptions.employed')}
            </SelectItem>
            <SelectItem value="self-employed">
              {t('financialStep.employmentOptions.selfEmployed')}
            </SelectItem>
            <SelectItem value="part-time">
              {t('financialStep.employmentOptions.partTime')}
            </SelectItem>
            <SelectItem value="contract">
              {t('financialStep.employmentOptions.contract')}
            </SelectItem>
            <SelectItem value="student">{t('financialStep.employmentOptions.student')}</SelectItem>
            <SelectItem value="unemployed">
              {t('financialStep.employmentOptions.unemployed')}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {!hasProfileIncome || userProfile?.monthly_income == null ? (
          <div className="space-y-2">
            <Label htmlFor="income">{t('financialStep.monthlyIncome')}</Label>
            <ThemedInput
              id="income"
              type="number"
              placeholder={t('financialStep.incomePlaceholder')}
              value={formData.monthly_income}
              onChange={(e) => onFormChange('monthly_income', e.target.value)}
              data-testid="income-input"
            />
          </div>
        ) : (
          <div className="space-y-2">
            {/* Read-only: income already on file. Styled as information, not as a field. */}
            <p id="income-on-file" className="text-sm font-medium leading-none">
              {t('financialStep.monthlyIncome')}
            </p>
            <div
              aria-labelledby="income-on-file"
              role="group"
              className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted p-3"
            >
              <span className="font-medium text-foreground">
                {formatNAD(userProfile.monthly_income)}
              </span>
              <span className="text-xs text-muted-foreground">
                {t('financialStep.fromProfile')}
              </span>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="expenses">{t('financialStep.monthlyExpenses')}</Label>
          <ThemedInput
            id="expenses"
            type="number"
            placeholder={t('financialStep.expensesPlaceholder')}
            value={formData.monthly_expenses}
            onChange={(e) => onFormChange('monthly_expenses', e.target.value)}
            data-testid="expenses-input"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="debt">{t('financialStep.existingDebt')}</Label>
        <ThemedInput
          id="debt"
          type="number"
          placeholder={t('financialStep.debtPlaceholder')}
          value={formData.existing_debt}
          onChange={(e) => onFormChange('existing_debt', e.target.value)}
          data-testid="debt-input"
        />
        <p className="text-xs text-muted-foreground">{t('financialStep.debtHelp')}</p>
      </div>
    </>
  );
}
