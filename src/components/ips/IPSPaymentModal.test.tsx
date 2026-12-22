import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { useState } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IPSPaymentModal } from './IPSPaymentModal';

const initiate = vi.fn();
const close = vi.fn();
const toast = vi.fn();
let address: string;
let transaction: { status: string; creditorVpa?: string } | null | undefined;

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('convex/react', () => ({
  useMutation: () => initiate,
  useQuery: (query: FunctionReference<'query'>, args: unknown) => {
    if (args === 'skip') return undefined;
    switch (getFunctionName(query)) {
      case 'payments:getPayoffQuote':
        return { payoffQuote: 5065 };
      case 'ips/ipsVpa:getMySavedVpas':
        // A fresh object each render simulates reactive address updates.
        return {
          success: true,
          vpas: [
            {
              id: 'saved',
              vpa_address: address,
              source: 'alias_directory',
              is_default: true,
              is_usable: true,
            },
          ],
        };
      case 'ips/ipsTransactions:getTransaction':
        expect(args).toEqual({ transactionId: 'ips-1' });
        return transaction;
    }
  },
}));

function Payment({ available = true }: { available?: boolean }) {
  const [client] = useState(() => new QueryClient());
  const [amount, setAmount] = useState('750.00');
  return (
    <MemoryRouter initialEntries={['/payment']}>
      <Routes>
        <Route
          path="/payment"
          element={
            <QueryClientProvider client={client}>
              <IPSPaymentModal
                isOpen
                loan={{ id: 'loan-2', loanNumber: 'OG-1002', purpose: 'Home repairs' }}
                available={available}
                outstandingBalance={5000}
                monthlyPayment={1733.77}
                amount={amount}
                onAmountChange={setAmount}
                onClose={close}
              />
            </QueryClientProvider>
          }
        />
        <Route path="/dashboard" element={<Landed />} />
      </Routes>
    </MemoryRouter>
  );
}

function Landed() {
  const { state } = useLocation();
  return <p data-testid="landed">dashboard:{(state as { tab?: string } | null)?.tab}</p>;
}

const click = (id: string) => fireEvent.click(screen.getByTestId(id));
function review() {
  click('ips-continue-btn');
  click('ips-continue-btn');
}

describe('IPS repayment review and live result', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    transaction = { status: 'pending' };
    address = 'fixture@test';
    initiate.mockResolvedValue({
      success: true,
      ips_transaction_id: 'ips-1',
      msg_id: 'REF-1',
      outstanding_after: 4250,
    });
  });

  it('carries the chosen loan and exact amount into the request and waits for confirmation', async () => {
    const { rerender } = render(<Payment />);
    expect(screen.getByTestId('ips-amount-input')).toHaveValue(750);
    review();
    expect(screen.getByTestId('ips-loan')).toHaveTextContent(/OG-1002.*Home repairs/);
    expect(screen.getByTestId('ips-review-total')).toHaveTextContent(/N\$\s?750\.00/);
    expect(screen.queryByText(/balance after payment/i)).not.toBeInTheDocument();
    click('ips-pay-now-btn');
    expect(await screen.findByText('Payment requested')).toHaveFocus();
    expect(initiate).toHaveBeenCalledTimes(1);
    expect(initiate).toHaveBeenCalledWith(
      expect.objectContaining({
        loanId: 'loan-2',
        amount: 750,
        payerAliasId: 'saved',
        payerVpa: 'fixture@test',
      })
    );
    expect(screen.getByRole('status')).toHaveTextContent('REF-1');
    expect(screen.getByTestId('ips-result-recipient')).toHaveTextContent(
      /recipient unavailable.*lender/i
    );
    expect(screen.queryByText(/4,250/)).not.toBeInTheDocument();
    expect(toast).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    transaction = { status: 'completed' };
    rerender(<Payment available={false} />);
    expect(screen.getByRole('status')).toHaveTextContent('Payment confirmed');
    click('ips-done-btn');
    expect(close).toHaveBeenCalledWith('confirmed');
  });

  it('sends a borrower who needs another address to Banking, not to an unusable form', () => {
    render(<Payment />);
    click('ips-continue-btn');
    expect(screen.queryByText('Use a different address')).not.toBeInTheDocument();
    expect(screen.queryByTestId('vpa-input')).not.toBeInTheDocument();
    expect(screen.getByText(/register and confirm it in banking/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open Banking' }));
    expect(close).toHaveBeenCalledWith('cancelled');
    expect(screen.getByTestId('landed')).toHaveTextContent('dashboard:banking');
  });

  it('displays the IPS recipient from the request or transaction only after submission', async () => {
    initiate.mockResolvedValueOnce({
      success: true,
      ips_transaction_id: 'ips-1',
      payee_vpa: 'payments@fixture',
    });
    const { rerender } = render(<Payment />);
    review();
    expect(screen.getByTestId('ips-review-recipient')).toHaveTextContent(
      /unavailable before request/i
    );
    expect(screen.queryByText(/collections@|payments@/)).not.toBeInTheDocument();
    click('ips-pay-now-btn');
    expect(await screen.findByTestId('ips-result-recipient')).toHaveTextContent('payments@fixture');
    expect(initiate.mock.calls[0][0]).not.toHaveProperty('payeeVpa');
    transaction = { status: 'pending', creditorVpa: 'recorded@fixture' };
    rerender(<Payment />);
    expect(screen.getByTestId('ips-result-recipient')).toHaveTextContent('recorded@fixture');
  });

  it('requires another review after a changed payment address or amount', async () => {
    const { rerender } = render(<Payment />);
    review();
    address = 'changed@test';
    rerender(<Payment />);
    expect(screen.getByTestId('ips-pay-now-btn')).toBeDisabled();
    click('ips-back-btn');
    click('ips-back-btn');
    const input = screen.getByTestId('ips-amount-input');
    fireEvent.change(input, { target: { value: '617.259' } });
    expect(screen.getByTestId('ips-continue-btn')).toBeDisabled();
    fireEvent.change(input, { target: { value: '617.25' } });
    review();
    expect(screen.getByTestId('ips-review-total')).toHaveTextContent(/617\.25/);
    click('ips-pay-now-btn');
    await screen.findByText('Payment requested');
    expect(initiate).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 617.25, payerVpa: address })
    );
  });

  it('keeps unconfirmed and failed outcomes distinct without a success callback', async () => {
    transaction = undefined;
    const { rerender } = render(<Payment />);
    review();
    click('ips-pay-now-btn');
    await screen.findByText('Payment requested');
    for (const [status, headline] of [
      ['processing', 'Payment requested'],
      ['timeout', 'Payment status unavailable'],
      ['failed', 'Payment failed'],
      ['reversed', 'Payment reversed'],
    ]) {
      transaction = { status };
      rerender(<Payment />);
      expect(screen.getByRole('status')).toHaveTextContent(headline);
    }
    transaction = null;
    rerender(<Payment />);
    expect(screen.getByRole('status')).toHaveTextContent('Payment status unavailable');
    click('ips-done-btn');
    expect(close).toHaveBeenCalledWith('submitted');
    expect(toast).not.toHaveBeenCalled();
  });
});
