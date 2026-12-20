import LandingButton from '@/components/landing/LandingButton';
import LandingCard from '@/components/landing/LandingCard';
import { Slider } from '@/components/ui/slider';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import { LOAN_AMOUNT_MAX, LOAN_AMOUNT_MIN } from '@/pages/LoanApplication/loanLimits';
import { formatNAD } from '@/utils/currency';
import { ArrowRight, Calculator, Info } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

/** The terms the application offers (LoanDetailsStep), shown as explicit choices. */
const TERMS = [1, 3, 5] as const;
const termLabel = (months: number) => `${months} month${months === 1 ? '' : 's'}`;

const LoanCalculator = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loanAmount, setLoanAmount] = useState([5000]);
  const [loanTerm, setLoanTerm] = useState<number>(3);
  const interestRate = 28;

  const estimate = useMemo(() => {
    const principal = loanAmount[0];
    const months = loanTerm;
    const monthlyRate = interestRate / 100 / 12;
    const monthly =
      (principal * (monthlyRate * (1 + monthlyRate) ** months)) / ((1 + monthlyRate) ** months - 1);
    const total = monthly * months;
    return { monthly, total, interest: total - principal };
  }, [loanAmount, loanTerm]);

  // Signed-out visitors return to the application after signing in. No figures travel in
  // the URL; the application starts from its own defaults.
  const apply = () => navigate(user ? '/loan-application' : '/auth?next=/loan-application');

  return (
    <section id="loans" className="relative scroll-mt-24 py-20 md:py-28">
      <div className="container mx-auto px-4 md:px-8">
        <div className="mb-16 text-center">
          <h2 className="mb-4 text-3xl font-bold text-[#274F35] md:text-4xl lg:text-5xl">
            Loan calculator
          </h2>
          <p className="mx-auto max-w-2xl text-lg text-[#274F35]/70 md:text-xl">
            Estimate your repayment using a representative rate below the regulatory ceiling.
          </p>
        </div>

        <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-2">
          <LandingCard className="p-6 md:p-8">
            <div className="mb-8 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF5EB]">
                <Calculator className="h-6 w-6 text-[#3F713E]" />
              </div>
              <h3 className="text-xl font-bold text-[#274F35]">Calculate your loan</h3>
            </div>

            <div className="space-y-8">
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3">
                  <span className="text-sm font-medium text-[#274F35]">Loan amount</span>
                  <strong className="text-xl tabular-nums text-[#3F713E]">
                    {formatNAD(loanAmount[0])}
                  </strong>
                </div>
                <Slider
                  value={loanAmount}
                  onValueChange={setLoanAmount}
                  max={LOAN_AMOUNT_MAX}
                  min={LOAN_AMOUNT_MIN}
                  step={500}
                  thumbLabel="Loan amount"
                  thumbValueText={formatNAD(loanAmount[0])}
                />
                <div
                  className="mt-3 flex justify-between text-xs text-muted-foreground"
                  aria-hidden
                >
                  <span>{formatNAD(LOAN_AMOUNT_MIN)}</span>
                  <span>{formatNAD(LOAN_AMOUNT_MAX)}</span>
                </div>
              </div>
              <div>
                <p id="calculator-term-label" className="mb-4 text-sm font-medium text-[#274F35]">
                  Loan term
                </p>
                {/* Native radios sharing a name: arrow keys move between the terms. */}
                <div
                  role="radiogroup"
                  aria-labelledby="calculator-term-label"
                  className="grid grid-cols-3 gap-2"
                >
                  {TERMS.map((months) => (
                    <label key={months} className="relative">
                      <input
                        type="radio"
                        name="calculator-term"
                        value={months}
                        checked={loanTerm === months}
                        onChange={() => setLoanTerm(months)}
                        className="peer sr-only"
                      />
                      <span
                        className={cn(
                          'flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-2 text-sm font-semibold transition-colors',
                          'border-input bg-white text-[#274F35] hover:bg-[#EEF5EB]',
                          'peer-checked:border-[#274F35] peer-checked:bg-[#274F35] peer-checked:text-white',
                          'peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2'
                        )}
                      >
                        {termLabel(months)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-[#DCE8D8] bg-[#EEF5EB] p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-medium text-[#274F35]">
                  <Info className="h-4 w-4" />
                  Representative APR
                </div>
                <p className="text-2xl font-bold text-[#3F713E]">{interestRate}% p.a.</p>
                <p className="mt-1 text-xs text-[#274F35]/55">
                  The final rate depends on credit assessment and cannot exceed 32%.
                </p>
              </div>
            </div>
          </LandingCard>

          <div className="relative overflow-hidden rounded-3xl border border-[#7CA05C]/40 bg-gradient-to-br from-[#274F35] to-[#3F713E] p-6 text-white shadow-lg md:p-8">
            <div className="mb-8 flex items-center justify-between border-b border-dashed border-white/25 pb-4">
              <h3 className="text-xl font-semibold">Loan estimate</h3>
              <span className="rounded bg-white/10 px-2 py-1 text-xs">Indicative</span>
            </div>
            <dl className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-x-3">
                <dt className="text-sm text-white/65">Monthly payment</dt>
                <dd
                  className="text-2xl font-bold tabular-nums sm:text-3xl"
                  data-testid="calculator-monthly"
                >
                  {formatNAD(estimate.monthly)}
                </dd>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-x-3">
                <dt className="text-sm text-white/65">Total amount</dt>
                <dd className="text-2xl font-bold tabular-nums text-white/90">
                  {formatNAD(estimate.total)}
                </dd>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-x-3 border-b border-dashed border-white/25 pb-6">
                <dt className="text-sm text-white/65">Total interest</dt>
                <dd className="text-2xl font-bold tabular-nums text-[#DCE8D8]">
                  {formatNAD(estimate.interest)}
                </dd>
              </div>
            </dl>
            <div className="pt-8">
              <LandingButton variant="primary" fullWidth onClick={apply}>
                Apply now <ArrowRight className="h-5 w-5" />
              </LandingButton>
              <p className="mt-4 text-center text-xs text-primary-foreground">
                This is an estimate. A loan officer reviews your application after KYC.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default LoanCalculator;
