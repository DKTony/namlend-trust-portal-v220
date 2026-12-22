import { fireEvent, render, screen } from '@testing-library/react';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { SelfServicePortal } from './SelfServicePortal';

const loan = {
  _id: 'loan-1',
  loanNumber: 'LN-123',
  principal: 5000,
  termMonths: 3,
  interestRate: 32,
  status: 'active',
  createdAt: Date.UTC(2026, 1, 1),
};

function record(status: string, loanId = loan._id) {
  return {
    _id: `${loanId}-${status}`,
    loanId,
    status,
    referenceNumber: `REF-${loanId}-${status}`,
    method: 'bank_transfer',
    amount: 750,
    feesPaid: 2,
    createdAt: Date.UTC(2026, 1, 2),
  };
}

let payments: ReturnType<typeof record>[] | undefined;
const createObjectURL = vi.fn((_file: Blob) => 'blob:fixture');

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { email: 'client@example.test' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('convex/react', () => ({
  useQuery: (query: FunctionReference<'query'>) => {
    switch (getFunctionName(query)) {
      case 'loans:getMyLoans':
        return [loan];
      case 'payments:getMyPayments':
        return payments;
      default:
        return [];
    }
  },
  useMutation: () => vi.fn(),
}));

function readDownload() {
  expect(createObjectURL).toHaveBeenCalledTimes(1);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(createObjectURL.mock.calls[0][0]);
  });
}

function openReceipts() {
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Receipts' }), { button: 0 });
}

describe('Self-service payment records', () => {
  beforeEach(() => {
    loan.status = 'active';
    payments = ['pending', 'processing', 'completed', 'failed', 'reversed', 'refunded'].map(
      (status) => record(status)
    );
    createObjectURL.mockClear();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('only offers receipts for completed payments and removes the action on reversal', async () => {
    const { rerender } = render(<SelfServicePortal />);
    openReceipts();
    expect(screen.getByText('Failed attempt')).toBeVisible();
    expect(screen.getByText('Pending instruction')).toBeVisible();
    expect(screen.getAllByRole('button', { name: /receipt/i })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Receipt for REF-loan-1-completed' }));
    const receipt = await readDownload();
    expect(receipt).toContain('Recorded: 2 Feb 2026');
    expect(receipt).toContain('Status: COMPLETED');
    expect(receipt).toContain('Reference: REF-loan-1-completed');
    expect(receipt).toContain('Loan: LN-123');
    expect(receipt).toContain('Payment Method: BANK TRANSFER (EFT)');
    expect(receipt).not.toMatch(/failed|pending|OG FINANCIAL|mgholdingsptyltd/i);

    payments = [{ ...record('completed'), status: 'reversed' }];
    rerender(<SelfServicePortal />);
    expect(screen.queryByRole('button', { name: /receipt/i })).not.toBeInTheDocument();
  });

  it('exports status-labelled activity for only the chosen loan without calculating totals', async () => {
    payments = [...(payments ?? []), record('completed', 'loan-2')];
    render(<SelfServicePortal />);
    fireEvent.click(screen.getByRole('button', { name: 'Download activity for loan LN-123' }));
    const activity = await readDownload();
    expect(activity).toContain('RECENT LOAN ACTIVITY');
    expect(activity).toContain('2 Feb 2026 - Completed');
    expect(activity).toContain('latest 50 payment records across your loans');
    expect(activity).toMatch(/Failed attempt .* REF-loan-1-failed/);
    expect(activity).toMatch(/Pending instruction .* REF-loan-1-pending/);
    expect(activity).toMatch(/Completed .* REF-loan-1-completed/);
    expect(activity).not.toMatch(/loan-2|total paid|remaining|this is an official statement/i);
  });

  it('shows the loan status in plain words', () => {
    loan.status = 'paid_off';
    render(<SelfServicePortal />);
    expect(screen.getByText('Paid off')).toBeVisible();
    expect(screen.getByText('Created: 1 Feb 2026')).toBeVisible();
    expect(screen.queryByText('paid_off')).not.toBeInTheDocument();
  });

  it('gives no turnaround time for a reschedule request', () => {
    render(<SelfServicePortal />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Requests' }), { button: 0 });
    expect(screen.getByText('Need Help?')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Request Reschedule' }));
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(document.body.textContent).not.toMatch(/\d+\s*(-\s*\d+\s*)?h(ou)?rs/i);
  });

  it('waits for payment records before enabling exports or reporting an empty list', () => {
    payments = undefined;
    render(<SelfServicePortal />);
    expect(screen.getByRole('button', { name: /Download activity/ })).toBeDisabled();
    openReceipts();
    expect(screen.getByRole('status')).toHaveTextContent(/Loading payment records/);
    expect(screen.queryByText('No Payments Found')).not.toBeInTheDocument();
  });
});
