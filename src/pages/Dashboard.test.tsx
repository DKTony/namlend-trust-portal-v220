import '@/i18n';
import dashboard from '@/i18n/locales/en/dashboard.json';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dashboard from './Dashboard';

// The real layout asks about the pointer and screen; jsdom has no answer.
window.matchMedia ??= ((media: string) => ({
  matches: false,
  media,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
})) as unknown as typeof window.matchMedia;

/** What the server answers, by function name. An Error fails that one query. */
let answers: Record<string, unknown>;
const answerFor = (query: FunctionReference<'query'>) => {
  const name = getFunctionName(query);
  return name in answers ? answers[name] : [];
};

vi.mock('convex/react', () => ({
  // As in Convex: `useQuery` throws a failed query, `useQueries` returns it as a value.
  useQuery: (query: FunctionReference<'query'>, args?: unknown) => {
    if (args === 'skip') return undefined;
    const answer = answerFor(query);
    if (answer instanceof Error) throw answer;
    return answer;
  },
  useQueries: (queries: Record<string, { query: FunctionReference<'query'> }>) =>
    Object.fromEntries(Object.entries(queries).map(([key, { query }]) => [key, answerFor(query)])),
  useMutation: () => vi.fn(),
  useAction: () => vi.fn(),
  useConvexAuth: () => ({ isAuthenticated: true, isLoading: false }),
}));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'client-1', email: 'client@example.test' },
    userRole: 'client',
    loading: false,
    signOut: vi.fn(),
  }),
}));
vi.mock('@/hooks/useErrorHandler', () => ({ useErrorHandler: () => ({ trackAction: vi.fn() }) }));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ hasFeature: () => true, isLoading: false }),
}));

const DUE = Date.UTC(2027, 0, 5, 8);
const PAID = Date.UTC(2026, 10, 12, 8);
const baseline = () => ({
  'users:getMyProfile': { fullName: 'Test Client', email: 'client@example.test' },
  'loans:getMyLoans': [
    {
      _id: 'loan-000001',
      principal: 5000,
      purpose: 'School fees',
      termMonths: 3,
      interestRate: 32,
      status: 'active',
      outstandingBalance: 4000,
      totalRepayment: 5269.01,
      totalPaid: 1269.01,
    },
  ],
  'loans:getMyPortfolioSummary': {
    outstandingPrincipal: 4000,
    latestCreditScore: 700,
    nextInstallment: { dueDate: DUE, amountDue: 1756.34 },
  },
  'loans:getMyApplications': [
    {
      loanId: 'loan-000002',
      principal: 3000,
      termMonths: 3,
      status: 'rejected',
      createdAt: PAID,
      submittedAt: PAID,
      agreement: null,
    },
  ],
  'payments:getMyPayments': [
    { _id: 'pay-1', amount: 1269.01, status: 'completed', paymentDate: PAID, createdAt: PAID },
  ],
  'kycDocuments:getMyKycOverview': {
    eligible: true,
    requiredDocumentTypes: ['id'],
    approvedRequiredDocumentTypes: ['id'],
    status: 'verified',
  },
  'notifications:getMyNotifications': [],
  'notifications:getUnreadCount': 0,
});

const show = (tab?: string) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/dashboard', state: tab ? { tab } : null }]}>
      <Dashboard />
    </MemoryRouter>
  );
const failed = () => new Error('Server Error');
/** The navigation that must survive any one failure. */
const expectShell = () => expect(screen.getAllByText('My Loans').length).toBeGreaterThan(0);

describe('client dashboard', () => {
  beforeEach(() => {
    answers = baseline();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('writes the next payment and payment history dates with the month as a word', () => {
    const { unmount } = show();
    expect(screen.getByText('5 Jan 2027')).toBeVisible();
    expect(screen.getByText(dashboard.stats.totalBalance)).toBeVisible();
    unmount();
    show('payments');
    expect(screen.getByText('12 Nov 2026')).toBeVisible();
  });

  it('shows a declined application in the rejected tone, not the brand green', () => {
    show('applications');
    const badge = within(screen.getByTestId('application-card')).getByText('Not approved');
    expect(badge.className).toContain('--status-rejected');
    expect(badge.className).not.toContain('bg-primary');
  });

  describe('when one query fails', () => {
    it('keeps the overview and never shows a zero balance for one it could not load', () => {
      answers['loans:getMyPortfolioSummary'] = failed();
      show();
      expectShell();
      expect(screen.getByRole('alert')).toHaveTextContent("Your balance couldn't be loaded");
      // The balance card goes too: its fallback value would read as "you owe nothing".
      expect(screen.queryByText(dashboard.stats.totalBalance)).not.toBeInTheDocument();
      expect(screen.getByText('Payments made')).toBeVisible();
    });

    it.each([
      ['loans:getMyLoans', 'loans', "Your loans couldn't be loaded", 'No loans yet'],
      [
        'loans:getMyApplications',
        'applications',
        "Your applications couldn't be loaded",
        'No applications in progress',
      ],
      [
        'payments:getMyPayments',
        'payments',
        "Your payments couldn't be loaded",
        'No payments found.',
      ],
    ])('says %s failed instead of claiming there is nothing', (query, tab, message, empty) => {
      answers[query] = failed();
      show(tab);
      expectShell();
      expect(screen.getByRole('alert')).toHaveTextContent(message);
      expect(screen.queryByText(empty)).not.toBeInTheDocument();
    });

    it('does not invite a new application when existing ones could not be checked', () => {
      answers['loans:getMyApplications'] = failed();
      show();
      expectShell();
      expect(screen.getByRole('alert')).toHaveTextContent("Your applications couldn't be loaded");
      expect(screen.queryByRole('button', { name: /apply now/i })).not.toBeInTheDocument();
    });

    it.each([
      ['kycDocuments:getMyKycOverview', undefined],
      ['ips/ipsOnboarding:getMyOnboarding', 'banking'],
      ['collections:getMyRescheduleRequests', 'self-service'],
    ])('contains %s inside its own section', (query, tab) => {
      answers[query] = failed();
      show(tab);
      expectShell();
      expect(screen.getByRole('alert')).toBeVisible();
    });

    it('keeps the page when only the notifications fail', () => {
      answers['notifications:getMyNotifications'] = failed();
      show();
      expect(screen.getByText('5 Jan 2027')).toBeVisible();
      expect(
        screen.getByRole('button', { name: /notifications couldn't be loaded/i })
      ).toBeVisible();
    });

    it('loads the section once Try again works', async () => {
      answers['loans:getMyLoans'] = failed();
      show('loans');
      answers = baseline();
      await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByText('School fees')).toBeVisible();
    });

    it('clears a broken section when the borrower moves to another one', async () => {
      answers['ips/ipsOnboarding:getMyOnboarding'] = failed();
      show('banking');
      expect(screen.getByRole('alert')).toBeVisible();
      await act(async () =>
        fireEvent.click(screen.getAllByRole('button', { name: 'My Loans' })[0])
      );
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByText('School fees')).toBeVisible();
    });
  });
});
