import '@/i18n';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ReviewSubmitStep from './ReviewSubmitStep';

const formData = {
  amount: '5000',
  term: '3',
  purpose: 'education',
  employment_status: 'employed',
  monthly_income: '15000',
  monthly_expenses: '',
  existing_debt: '345.67',
};
const loanDetails = {
  amount: 5000,
  term: 3,
  interestRate: 32,
  monthlyPayment: 1756.335237,
  totalRepayment: 5269.005711,
};

describe('ReviewSubmitStep', () => {
  it('presents purpose, debt and repayment costs, explaining the default for blank expenses', () => {
    render(<ReviewSubmitStep formData={formData} loanDetails={loanDetails} />);
    const review = screen.getByTestId('loan-review');
    expect(review).toHaveTextContent('Education');
    expect(review).toHaveTextContent('3 months');
    expect(review).toHaveTextContent('32% APR');
    expect(review).toHaveTextContent(/N\$\s*15,000\.00/);
    expect(review).toHaveTextContent(/Blank expenses or debt/);
    expect(review).not.toHaveTextContent(/NaN|undefined|Infinity/);
    expect(screen.getByTestId('loan-review-expenses')).toHaveTextContent(/N\$\s*0\.00/);
    expect(screen.getByTestId('loan-review-debt')).toHaveTextContent(/N\$\s*345\.67/);
    expect(screen.getByTestId('loan-review-monthly')).toHaveTextContent(/N\$\s*1,756\.34/);
    expect(screen.getByTestId('loan-review-interest')).toHaveTextContent(/N\$\s*269\.01/);
    expect(screen.getByTestId('loan-review-total')).toHaveTextContent(/N\$\s*5,269\.01/);
    expect(screen.getByTestId('loan-review-fees')).toHaveTextContent('excludes fees');
    expect(review).toHaveTextContent('Ask your lender for the Terms of Service and Privacy Policy');
    expect(review).not.toHaveTextContent(/you agree to/i);
    expect(screen.getByRole('link', { name: /finance@/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/^mailto:finance@mgholdingsptyltd\.com\?subject=[^&]+$/)
    );
    expect(screen.getByRole('link', { name: /264/ })).toHaveAttribute('href', 'tel:+264814174288');
  });

  it('shows entered expenses and updates the note when blank debt is filled in', () => {
    const values = { ...formData, monthly_expenses: '2500.99', existing_debt: '' };
    const { rerender } = render(<ReviewSubmitStep formData={values} loanDetails={loanDetails} />);
    expect(screen.getByTestId('loan-review-debt')).toHaveTextContent(/N\$\s*0\.00/);
    expect(screen.getByTestId('loan-review-expenses')).toHaveTextContent(/N\$\s*2,500\.99/);
    expect(screen.getByText(/Blank expenses or debt/)).toBeVisible();
    rerender(
      <ReviewSubmitStep formData={{ ...values, existing_debt: '1300' }} loanDetails={loanDetails} />
    );
    expect(screen.getByTestId('loan-review-debt')).toHaveTextContent(/N\$\s*1,300\.00/);
    expect(screen.queryByText(/Blank expenses or debt/)).not.toBeInTheDocument();
  });
});
