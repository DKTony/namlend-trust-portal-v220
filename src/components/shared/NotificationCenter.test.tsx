import { fireEvent, render, screen } from '@testing-library/react';
import { getFunctionName } from 'convex/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'borrower' } }) }));
vi.mock('convex/react', () => ({
  useQuery: (ref: Parameters<typeof getFunctionName>[0]) =>
    getFunctionName(ref) === 'notifications:getMyNotifications' ? notifications : 3,
  useMutation: () => vi.fn(),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Application notifications', () => {
  it('preserves the amount and custom messages while omitting automated decision promises', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
    render(
      <MemoryRouter>
        <NotificationCenter />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByTestId('notification-bell'));
    expect(
      screen.getByText('Your loan application for N$5,000 was submitted for review.')
    ).toBeVisible();
    expect(screen.getByText('Your loan application is under review.')).toBeVisible();
    expect(screen.queryByText(/notify you/i)).not.toBeInTheDocument();
    expect(screen.getByText(notifications[2].message)).toBeVisible();
    expect(notifications[0].message).toMatch(/within 24 hours/);
  });
});
