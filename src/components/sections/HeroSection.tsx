import LandingButton from '@/components/landing/LandingButton';
import LandingCard from '@/components/landing/LandingCard';
import { useAuth } from '@/hooks/useAuth';
import { ArrowRight, Shield, Zap } from 'lucide-react';
import { LOAN_AMOUNT_MAX, LOAN_AMOUNT_MIN } from '@/pages/LoanApplication/loanLimits';
import { formatNAD } from '@/utils/currency';
import { useNavigate } from 'react-router-dom';

const HeroSection = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  // Signed-out visitors sign in and return to the application. Nothing they typed here
  // is carried in the URL.
  const apply = () => navigate(user ? '/loan-application' : '/auth?next=/loan-application');
  const calculate = () =>
    document.getElementById('loans')?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });

  return (
    <section className="relative flex min-h-screen items-center overflow-hidden pb-16 pt-24">
      <div className="absolute inset-x-0 top-0 -z-10 h-[34rem] bg-[radial-gradient(circle_at_top_left,rgba(124,160,92,0.18),transparent_55%)]" />
      <div className="container relative z-10 mx-auto px-4 md:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div className="text-center lg:text-left">
            <div className="mb-8 flex flex-wrap justify-center gap-3 lg:justify-start">
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-muted px-4 py-2 text-sm font-bold uppercase tracking-wider text-foreground">
                <Shield className="h-4 w-4" /> NAMFISA licensed
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-4 py-2 text-sm font-bold uppercase tracking-wider text-foreground">
                <Zap className="h-4 w-4 text-[var(--brand-secondary)]" /> Credit review
              </span>
            </div>

            <h1 className="mb-6 font-sans text-4xl font-bold leading-tight text-foreground sm:text-5xl md:text-6xl lg:text-7xl">
              Quick loans for <span className="text-primary">every Namibian</span>
            </h1>
            <p className="mx-auto mb-8 max-w-xl text-lg text-foreground/75 md:text-xl lg:mx-0">
              Apply online with transparent terms. Your verified application goes directly to an OG
              Financial Services loan officer for credit review.
            </p>
            <div className="mb-10 flex flex-col justify-center gap-4 sm:flex-row lg:justify-start">
              <LandingButton variant="primary" onClick={apply}>
                Apply now <ArrowRight className="h-5 w-5" aria-hidden />
              </LandingButton>
              <LandingButton variant="secondary" onClick={calculate}>
                Calculate loan
              </LandingButton>
            </div>
            <div className="grid max-w-lg grid-cols-3 gap-4 text-left text-foreground lg:mx-0">
              <div>
                <strong className="block text-2xl">32%</strong>
                <span className="text-sm text-muted-foreground">Maximum APR</span>
              </div>
              <div>
                <strong className="block text-2xl">3 steps</strong>
                <span className="text-sm text-muted-foreground">Application</span>
              </div>
              <div>
                <strong className="block text-2xl">KYC</strong>
                <span className="text-sm text-muted-foreground">Verified first</span>
              </div>
            </div>
          </div>

          <div className="mx-auto w-full max-w-md">
            <LandingCard className="p-6 md:p-8">
              <div className="mb-6 text-center">
                <img
                  src="/og-financial-logo-v2.svg"
                  alt="OG Financial Services CC"
                  className="mx-auto mb-6 h-16 w-auto max-w-full"
                />
                <h2 className="text-2xl font-bold text-foreground">Start your application</h2>
                <p className="mt-1 text-sm text-muted-foreground">What you can apply for</p>
              </div>
              {/* What an applicant can expect, stated once. No inputs here: nothing on the landing
                  page is carried into the application. */}
              <dl className="space-y-3 text-sm text-foreground">
                <div className="flex flex-wrap justify-between gap-x-3 border-b border-border pb-3">
                  <dt className="text-muted-foreground">Loan amounts</dt>
                  <dd className="font-semibold tabular-nums">
                    {formatNAD(LOAN_AMOUNT_MIN)} to {formatNAD(LOAN_AMOUNT_MAX)}
                  </dd>
                </div>
                <div className="flex flex-wrap justify-between gap-x-3 border-b border-border pb-3">
                  <dt className="text-muted-foreground">Repayment terms</dt>
                  <dd className="font-semibold">1, 3 or 5 months</dd>
                </div>
                <div className="flex flex-wrap justify-between gap-x-3">
                  <dt className="text-muted-foreground">Maximum APR</dt>
                  <dd className="font-semibold tabular-nums">32%</dd>
                </div>
              </dl>
              <LandingButton variant="primary" fullWidth className="mt-6" onClick={apply}>
                Continue to application
              </LandingButton>
              <p className="mt-4 text-center text-xs text-muted-foreground">
                Applications require identity verification and a credit review.
              </p>
            </LandingCard>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
