import '@/i18n';
import auth from '@/i18n/locales/en/auth.json';
import dashboard from '@/i18n/locales/en/dashboard.json';
import landing from '@/i18n/locales/en/landing.json';
import application from '@/i18n/locales/en/loanApplication.json';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LoanSummaryPanel from './LoanSummaryPanel';

describe('Loan review guidance', () => {
  it('explains officer review and status tracking alongside the estimate', () => {
    render(
      <LoanSummaryPanel
        loanDetails={{
          amount: 5000,
          term: 3,
          interestRate: 32,
          monthlyPayment: 1756.335237,
          totalRepayment: 5269.005711,
        }}
      />
    );
    expect(screen.getByText('32% APR')).toBeVisible();
    expect(screen.getByTestId('loan-summary-fees')).toHaveTextContent(/excludes fees/i);
    expect(screen.getByRole('heading', { name: 'After you submit' })).toBeVisible();
    expect(screen.getByText(/a loan officer reviews/i)).toBeVisible();
    expect(screen.getByText(/check applications on your dashboard/i)).toBeVisible();
  });

  it('avoids unverified outcomes, delivery promises and timing across the application journey', () => {
    const copy = JSON.stringify([
      auth.brand,
      landing.hero,
      landing.features,
      dashboard,
      application,
    ]);
    expect(copy).not.toMatch(
      /financial health|AI-powered|approval in minutes|approved in minutes|instant (AI )?(pre-)?approval|24 hours|next business day|notify you/i
    );
    expect(JSON.stringify(landing.hero)).not.toMatch(/5 min|98%|N\$50M\+/i);
  });
});
