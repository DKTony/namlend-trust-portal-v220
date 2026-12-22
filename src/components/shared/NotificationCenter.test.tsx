import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { getFunctionName } from 'convex/server';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationCenter } from './NotificationCenter';

const notifications = [
  {
    _id: 'submitted',
    category: 'loan',
    title: 'Application Received',
    message: "Your loan application for N$5,000 is under review. We'll notify you within 24 hours.",
  },
  {
    _id: 'review',
    category: 'loan',
    title: 'Application Under Review',
    message:
      "Your loan application is now being reviewed by our team. We'll notify you once a decision is made.",
  },
  {
    _id: 'custom',
    category: 'loan',
    title: 'Application Received',
    message: 'Please return your signed document within 24 hours.',
  },
];

const profileNotice = {
  _id: 'profile-fill',
  category: 'account',
  entityType: 'profiles',
  title: 'Details added to your profile',
  actionUrl: '/dashboard',
  actionLabel: 'Check my profile',
  message:
    'While preparing your loan agreement for loan TEST-1, our staff added these details to your profile: ' +
    'ID / Passport no. ****1234, Address line 1, Account number ****5678. ' +
    'If any of them are not yours, correct them in your profile and contact us before you accept the agreement.',
};

const markRead = vi.fn();
const access = { role: 'client', profile: true, loading: false };
let notices: typeof notifications = [];
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'borrower' }, userRole: access.role }),
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    hasFeature: (key: string) => key === 'clientProfile' && access.profile,
    isLoading: access.loading,
  }),
}));
vi.mock('convex/react', () => ({
  useQuery: (ref: Parameters<typeof getFunctionName>[0]) =>
    getFunctionName(ref) === 'notifications:getMyNotifications' ? notices : notices.length,
  useMutation: () => markRead,
}));

function Destination() {
  const { pathname, state } = useLocation();
  return (
    <output>
      {pathname} / {state?.tab ?? 'none'}
    </output>
  );
}

function openNotifications() {
  render(
    <MemoryRouter initialEntries={['/payment']}>
      <NotificationCenter />
      <Destination />
    </MemoryRouter>
  );
  fireEvent.click(screen.getByTestId('notification-bell'));
}

beforeEach(() => {
  Object.assign(access, { role: 'client', profile: true, loading: false });
  markRead.mockReset();
  notices = [profileNotice];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Application notifications', () => {
  it('preserves the amount and custom messages while omitting automated decision promises', () => {
    notices = notifications;
    openNotifications();
    expect(
      screen.getByText('Your loan application for N$5,000 was submitted for review.')
    ).toBeVisible();
    expect(screen.getByText('Your loan application is under review.')).toBeVisible();
    expect(screen.queryByText(/notify you/i)).not.toBeInTheDocument();
    expect(screen.getByText(notifications[2].message)).toBeVisible();
    expect(notifications[0].message).toMatch(/within 24 hours/);
  });
});

describe('Agreement profile notifications', () => {
  it('shows masked details and correction guidance, then selects Profile on the dashboard', async () => {
    openNotifications();
    const details = screen.getByText(/Account number \*\*\*\*5678/);
    expect(details).toHaveTextContent('ID / Passport no. ****1234, Address line 1');
    expect(details).not.toHaveClass('line-clamp-2');
    expect(screen.getByText(/before accepting the agreement/)).toBeVisible();
    expect(screen.getByText(/address.*KYC review/)).toBeVisible();
    expect(screen.queryByText(/correct them in your profile/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Check my profile'));
    expect(await screen.findByText('/dashboard / profile')).toBeVisible();
    expect(markRead).toHaveBeenCalledWith({ notificationId: 'profile-fill' });
  });

  it.each([
    { role: 'client', profile: false, loading: false },
    { role: 'client', profile: true, loading: true },
    { role: 'loan_officer', profile: true, loading: false },
  ])('keeps the warning without offering unavailable navigation for %o', async (state) => {
    Object.assign(access, state);
    openNotifications();
    expect(screen.queryByText('Check my profile')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(/contact your lender before accepting/));
    await waitFor(() => expect(markRead).toHaveBeenCalledTimes(1));
    expect(screen.getByText('/payment / none')).toBeVisible();
  });

  it('preserves other account messages and their dashboard destination', async () => {
    const custom = { ...profileNotice, title: 'Welcome', message: 'Review your dashboard.' };
    notices = [custom];
    openNotifications();
    fireEvent.click(screen.getByText(custom.message));
    expect(await screen.findByText('/dashboard / none')).toBeVisible();
  });
});
