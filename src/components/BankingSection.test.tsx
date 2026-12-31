import { act, fireEvent, render, screen } from '@testing-library/react';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { ConvexError } from 'convex/values';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BankingSection } from './BankingSection';

let onboarding: Record<string, unknown> | null;
const startOnboarding = vi.fn();
const toast = vi.fn();

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'client-1' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('convex/react', () => ({
  useQuery: (query: FunctionReference<'query'>) =>
    getFunctionName(query) === 'ips/ipsOnboarding:getMyOnboarding' ? onboarding : [],
  useMutation: (mutation: FunctionReference<'mutation'>) =>
    getFunctionName(mutation) === 'ips/ipsOnboarding:startOnboarding' ? startOnboarding : vi.fn(),
}));

const application = (status: string) => ({
  _id: 'app-1',
  userId: 'client-1',
  status,
  createdAt: Date.UTC(2026, 11, 1),
});
const startButton = () => screen.queryByRole('button', { name: /start enrollment/i });

describe('starting IPP enrollment', () => {
  beforeEach(() => {
    onboarding = null;
    startOnboarding.mockReset().mockResolvedValue('app-1');
    toast.mockReset();
  });

  it('lets a borrower with no enrollment start one', async () => {
    render(<BankingSection />);
    await act(async () => fireEvent.click(startButton()!));
    expect(startOnboarding).toHaveBeenCalledExactlyOnceWith({});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('ignores a second tap while the first is still being sent', async () => {
    let finish = () => {};
    startOnboarding.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    render(<BankingSection />);
    fireEvent.click(startButton()!);
    expect(startButton()).toBeDisabled();
    fireEvent.click(startButton()!);
    expect(startOnboarding).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(startButton()).toBeEnabled();
  });

  it('says why enrollment could not start and lets the borrower try again', async () => {
    startOnboarding.mockRejectedValue(
      new ConvexError({ code: 'FORBIDDEN', message: 'Banking is not enabled.' })
    );
    render(<BankingSection />);
    await act(async () => fireEvent.click(startButton()!));
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Banking is not enabled.', variant: 'destructive' })
    );
    expect(startButton()).toBeEnabled();
  });

  it('moves on to linking a phone once enrollment has started', () => {
    onboarding = application('DEVICE_BINDING_REQUIRED');
    render(<BankingSection />);
    expect(startButton()).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /device binding/i }));
    expect(screen.getByRole('dialog', { name: 'Device Binding' })).toBeVisible();
  });

  // The server reads the borrower's existing record first, so starting again would not help.
  it.each(['SUSPENDED', 'DEREGISTERED', 'rejected'])(
    'sends a borrower whose enrollment is %s to the lender instead of offering a start',
    (status) => {
      onboarding = application(status);
      render(<BankingSection />);
      expect(startButton()).not.toBeInTheDocument();
      expect(screen.getByText(/contact your lender/i)).toBeVisible();
    }
  );
});
