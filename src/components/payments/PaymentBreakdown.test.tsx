import '@/i18n';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PaymentBreakdown } from './PaymentBreakdown';

const announcement = () => screen.getByTestId('payment-quote-status');

describe('PaymentBreakdown', () => {
  it('never shows a total that leaves out a fee still being quoted', () => {
    render(<PaymentBreakdown amount={5000} fee={undefined} total={5000} />);
    expect(screen.getByTestId('payment-fee')).toHaveTextContent('Calculating fee…');
    expect(screen.getByTestId('payment-total')).toHaveTextContent('Pending');
    expect(screen.getByTestId('payment-total')).not.toHaveTextContent(/5,000/);
    expect(screen.getByRole('group', { name: 'Payment total' })).toHaveAttribute(
      'aria-busy',
      'true'
    );
    expect(announcement()).toBeEmptyDOMElement();
  });

  it('shows amount, fee and total together and announces the complete quote', () => {
    const { rerender } = render(<PaymentBreakdown amount={5000} fee={undefined} total={5000} />);
    rerender(<PaymentBreakdown amount={5000} fee={50} total={5050} />);
    expect(screen.getByTestId('payment-fee')).toHaveTextContent(/N\$\s?50\.00/);
    expect(screen.getByTestId('payment-total')).toHaveTextContent(/N\$\s?5,050\.00/);
    expect(screen.getByRole('group', { name: 'Payment total' })).toHaveAttribute(
      'aria-busy',
      'false'
    );
    expect(announcement()).toHaveTextContent(
      /Total to pay N\$\s?5,050\.00, including a processing fee of N\$\s?50\.00\./
    );
    expect(announcement()).toHaveAttribute('aria-live', 'polite');
  });

  it('stays quiet until an amount is entered', () => {
    render(<PaymentBreakdown amount={0} fee={0} total={0} />);
    expect(announcement()).toBeEmptyDOMElement();
  });
});
