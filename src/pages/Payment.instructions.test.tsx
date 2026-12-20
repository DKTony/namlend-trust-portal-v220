import '@/i18n';
import PaymentModal from '@/components/modals/PaymentModal';
import { fireEvent, render, screen } from '@testing-library/react';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Payment from './Payment';

const submit = vi.fn();
const toast = vi.fn();
let quotedFee: number | undefined;

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'borrower' } }) }));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ isLoading: false, hasFeature: () => true }),
}));
vi.mock('@/hooks/use-toast', () => ({ toast: (args: unknown) => toast(args) }));
vi.mock('@/components/Layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock('convex/react', () => ({
  useMutation: () => submit,
  useQuery: (query: FunctionReference<'query'>, args: unknown) => {
    if (args === 'skip') return undefined;
    switch (getFunctionName(query)) {
      case 'loans:getMyLoans':
        return [{ _id: 'loan', status: 'active', principal: 5000 }];
      case 'payments:getPaymentFeeQuote':
        return quotedFee === undefined ? undefined : { fee: quotedFee };
      case 'payments:getPaymentSchedule':
        return [];
    }
  },
}));

function openPage() {
  render(
    <MemoryRouter>
      <Payment />
    </MemoryRouter>
  );
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '750' } });
}

const selectMethod = (id: string) =>
  fireEvent.mouseDown(screen.getByTestId('payment-method-' + id), { button: 0 });

describe('Payment instructions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    quotedFee = 18.75;
    submit.mockImplementation(async ({ method }) => ({
      method,
      amount: 750,
      fee: 18.75,
      total: 768.75,
      referenceNumber: 'FIX-101',
    }));
  });

  it.each([
    ['bank', 'bank_transfer', /through your bank/i],
    ['mobile', 'mobile_money', /mobile money/i],
    ['agent', 'cash', /agent/i],
    ['card', 'debit_order', /authorize/i],
  ] as const)('shows the remaining %s step and a pending reference', async (id, method, step) => {
    openPage();
    const action = screen.getByTestId('payment-submit-button');
    expect(action).toHaveTextContent('Review IPS payment');
    expect(screen.getByTestId('payment-next-steps')).toHaveTextContent('IPS request');
    selectMethod(id);
    expect(screen.getByTestId('payment-next-steps')).toHaveTextContent(step);
    expect(action).toHaveTextContent(
      method === 'debit_order' ? 'Get debit order reference' : 'Get payment instructions'
    );
    expect(screen.getByTestId('payment-fee')).toHaveTextContent(/18\.75/);
    expect(action).toHaveTextContent(/768\.75/);
    fireEvent.click(action);
    expect(await screen.findByRole('heading', { name: 'Awaiting payment' })).toHaveFocus();
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ method, amount: 750 }));
    expect(screen.getByTestId('payment-receipt')).toHaveTextContent(/pending.*does not transfer/i);
    expect(screen.getByTestId('payment-reference')).toHaveTextContent('FIX-101');
    expect(screen.getByTestId('payment-fee')).toHaveTextContent(/18\.75/);
    expect(screen.getByTestId('payment-total')).toHaveTextContent(/768\.75/);
    expect(screen.queryByTestId('payment-next-steps')).not.toBeInTheDocument();
  });

  it('distinguishes the fee lookup from submitting an instruction', () => {
    quotedFee = undefined;
    openPage();
    selectMethod('bank');
    const action = screen.getByTestId('payment-submit-button');
    expect(action).toBeDisabled();
    expect(action).toHaveTextContent('Checking the fee');
    expect(screen.getByTestId('payment-total')).toHaveTextContent('Pending');
    expect(submit).not.toHaveBeenCalled();
  });

  it('distinguishes a debit reference from authorization in the dashboard dialog', async () => {
    render(<PaymentModal isOpen userId="borrower" onClose={vi.fn()} />);
    fireEvent.change(screen.getByTestId('payment-amount-input'), { target: { value: '750' } });
    const action = screen.getByTestId('payment-confirm-button');
    expect(action).toHaveTextContent('Get payment instructions');
    selectMethod('card');
    expect(action).toHaveTextContent('Get debit order reference');
    expect(screen.getByTestId('payment-guidance')).toHaveTextContent(
      /mandate.*does not authorize/i
    );
    fireEvent.click(action);
    expect(await screen.findByTestId('receipt-guidance')).toHaveTextContent(/does not authorize/i);
    expect(toast).not.toHaveBeenCalled();
  });
});
