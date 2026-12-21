import { usePaymentOptions } from '@/hooks/usePaymentOptions';
import { recordedPaymentMethod, toCanonicalPaymentMethod } from '@/lib/paymentMethods';
import { fireEvent, render, screen } from '@testing-library/react';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaymentMethodPicker } from './PaymentMethodPicker';

const features = new Set<string>();
let loading = false;
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    isLoading: loading,
    hasFeature: (key: string) => loading || features.has(key),
  }),
}));

vi.mock('convex/react', () => ({
  useQuery: (query: FunctionReference<'query'>, args: { loanId: string }) => {
    expect(getFunctionName(query)).toBe('loanAgreements:getMyAgreement');
    if (args.loanId === 'missing') return null;
    return {
      status: args.loanId === 'unsigned' ? 'sent' : 'archived',
      acceptance: args.loanId === 'unsigned' ? null : { acceptedAt: 1 },
      snapshot: { fields: [{ key: 'registeredName', value: 'Lender ' + args.loanId }] },
    };
  },
}));

function Form({ loanId = 'one' }: { loanId?: string }) {
  const options = usePaymentOptions('ips');
  return <PaymentMethodPicker options={options} loanId={loanId} />;
}

describe('Borrower payment methods', () => {
  beforeEach(() => {
    loading = false;
    features.clear();
    for (const key of ['clientPayments', 'clientBanking', 'ippOnboarding']) features.add(key);
  });

  it('waits for tenant permissions, including both IPS dependencies, and clears revoked choices', () => {
    loading = true;
    const { rerender } = render(<Form />);
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    loading = false;
    rerender(<Form />);
    expect(screen.getByRole('tab', { name: 'IPS' })).toHaveAttribute('aria-selected', 'true');
    for (const key of ['clientBanking', 'ippOnboarding']) {
      features.delete(key);
      rerender(<Form />);
      expect(screen.queryByRole('tab', { name: 'IPS' })).not.toBeInTheDocument();
      expect(screen.queryByRole('tab', { selected: true })).not.toBeInTheDocument();
      expect(screen.getAllByRole('tab')).toHaveLength(4);
      features.add(key);
    }
    features.delete('clientPayments');
    rerender(<Form />);
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('No payment methods');
  });

  it('keeps instruction labels consistent with canonical receipt methods', () => {
    render(<Form />);
    for (const [id, canonical] of [
      ['bank', 'bank_transfer'],
      ['mobile', 'mobile_money'],
      ['card', 'debit_order'],
      ['agent', 'cash'],
    ]) {
      const tab = screen.getByTestId('payment-method-' + id);
      fireEvent.mouseDown(tab, { button: 0 });
      expect(tab).toHaveAttribute('aria-selected', 'true');
      expect(toCanonicalPaymentMethod(id)).toBe(canonical);
      expect(tab.textContent).toBe(recordedPaymentMethod(canonical)?.label);
      const guidance = screen.getByTestId('payment-guidance');
      expect(guidance).toHaveTextContent(/pending instruction/);
      expect(guidance).not.toHaveTextContent(/eWallet|BlueWallet|MTC|Visa|555 0123|collections@/i);
    }
    expect(recordedPaymentMethod('unknown')).toBeUndefined();
  });

  it('shows a lender only from this loan’s signed agreement, without treating it as a payee', () => {
    const { rerender } = render(<Form />);
    expect(screen.getByTestId('lender-verification')).toHaveTextContent('Lender one');
    rerender(<Form loanId="two" />);
    expect(screen.getByTestId('lender-verification')).toHaveTextContent('Lender two');
    expect(screen.getByTestId('payment-guidance')).toHaveTextContent(
      /recipient address is unavailable/i
    );
    for (const loanId of ['missing', 'unsigned']) {
      rerender(<Form loanId={loanId} />);
      expect(screen.getByTestId('lender-verification')).toHaveTextContent(/contact information/i);
      expect(screen.getByTestId('lender-verification')).not.toHaveTextContent(
        /Lender one|Lender two|Lender unsigned/
      );
    }
  });
});
