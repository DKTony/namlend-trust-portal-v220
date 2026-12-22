import { getAdminNavGroups } from '@/config/adminNav';
import { getPlatformNavGroups } from '@/pages/PlatformConsole/platformNav';
import { DEFAULT_BRANDING } from '@/types/branding';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardLayout from './DashboardLayout';
import { GroupedSidebar } from './GroupedSidebar';
import { SidebarDrawer } from './SidebarDrawer';

const signOut = vi.fn();
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { email: 'client@fixture.invalid' }, signOut }),
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ hasFeature: () => true }),
}));
vi.mock('@/context/BrandingContext', () => ({
  useBrandingSafe: () => ({ config: DEFAULT_BRANDING }),
}));
vi.mock('@/components/shared/ApprovalNotifications', () => ({ NotificationBell: () => null }));
vi.mock('@/components/shared/NotificationCenter', () => ({ NotificationCenter: () => null }));

function ClientShell() {
  const [tab, setTab] = useState('overview');
  return (
    <DashboardLayout activeTab={tab} onTabChange={setTab}>
      <h2>{tab === 'loans' ? 'Your loans' : 'Welcome'}</h2>
    </DashboardLayout>
  );
}

function resize(width: number) {
  vi.stubGlobal('innerWidth', width);
  fireEvent(window, new Event('resize'));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  resize(375);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Responsive navigation', () => {
  it('shows exactly one sidebar mode from phone through desktop, even after resizing an open drawer', () => {
    render(<ClientShell />);
    expect(screen.getByRole('button', { name: 'Applications' })).toHaveTextContent('Applications');
    resize(639);
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    for (const width of [640, 700, 767, 768, 1023]) {
      resize(width);
      expect(screen.queryByTestId('sidebar-drawer')).not.toBeInTheDocument();
      expect(screen.queryByTestId('sidebar-trigger')).not.toBeInTheDocument();
      expect(screen.queryByTestId('sidebar-desktop')).not.toBeInTheDocument();
      expect(screen.getByTestId('sidebar-rail')).not.toHaveClass('hidden');
      expect(screen.getByRole('button', { name: 'Account menu' })).toBeVisible();
    }

    resize(1024);
    expect(screen.getByTestId('sidebar-desktop')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Sign Out' })).toBeVisible();
    resize(375);
    expect(screen.queryByTestId('sidebar-drawer')).not.toBeInTheDocument();
    expect(screen.getByTestId('sidebar-trigger')).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps focus in the open dialog and restores it after Escape', async () => {
    render(<ClientShell />);
    const trigger = screen.getByRole('button', { name: 'Open navigation' });
    expect(screen.queryByTestId('sidebar-close')).not.toBeInTheDocument();
    fireEvent.click(trigger);
    const drawer = screen.getByRole('dialog', { name: 'Navigation' });
    const close = within(drawer).getByRole('button', { name: 'Close navigation' });
    const last = within(drawer).getByRole('button', { name: 'Sign Out' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, { key: 'Escape' });
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(drawer).not.toBeInTheDocument();
    expect(screen.queryByTestId('sidebar-backdrop')).not.toBeInTheDocument();
  });

  it('moves focus to the selected client tab heading and marks the active destination', async () => {
    render(<ClientShell />);
    fireEvent.click(screen.getByTestId('sidebar-trigger'));
    expect(screen.getByTestId('sidebar-nav-overview')).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByTestId('sidebar-nav-loans'));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Your loans' })).toHaveFocus());
    expect(screen.getByRole('button', { name: 'My Loans' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(screen.queryByTestId('sidebar-nav-loans')).not.toBeInTheDocument();
  });

  it.each([
    { moveFocus: false, target: 'Tenant list' },
    { moveFocus: true, target: 'Notifications' },
  ])('keeps focus on $target after a delayed navigation', async ({ moveFocus, target }) => {
    const shell = (ready: boolean) => (
      <>
        <SidebarDrawer>
          {(select) => <button onClick={() => select(false)}>Go to tenants</button>}
        </SidebarDrawer>
        <header>
          <h1>Platform</h1>
          <button>Notifications</button>
        </header>
        <main>{ready ? <h2>Tenant list</h2> : <h3>Overview metrics</h3>}</main>
      </>
    );
    const { rerender } = render(shell(false));
    fireEvent.click(screen.getByTestId('sidebar-trigger'));
    fireEvent.click(screen.getByRole('button', { name: 'Go to tenants' }));
    await waitFor(() => expect(screen.getByText('Platform')).toHaveFocus());
    if (moveFocus) screen.getByText('Notifications').focus();
    rerender(shell(true));
    await waitFor(() => expect(screen.getByText(target)).toHaveFocus());
  });

  it('exposes the rail sign-out action from a named account menu', async () => {
    resize(700);
    render(<ClientShell />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Account menu' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Sign Out' }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it.each([
    {
      base: '/admin',
      groups: getAdminNavGroups(true),
      group: 'Operations',
      label: 'Loans',
      path: '/admin/loans',
    },
    {
      base: '/platform',
      groups: getPlatformNavGroups(true),
      group: 'Commercial',
      label: 'Plans & Features',
      path: '/platform/plans',
    },
  ])(
    'closes $base navigation and focuses the new route heading',
    async ({ base, groups, group, label, path }) => {
      render(
        <MemoryRouter initialEntries={[base + '/overview']}>
          <GroupedSidebar groups={groups} />
          <main>
            <Routes>
              <Route path="/:consoleName/overview" element={<h2>Overview</h2>} />
              <Route path={path} element={<h2>{label}</h2>} />
            </Routes>
          </main>
        </MemoryRouter>
      );
      fireEvent.click(screen.getByTestId('sidebar-trigger'));
      expect(screen.getByTestId('sidebar-nav-overview')).toHaveAttribute('aria-current', 'page');
      const toggle = screen.getByRole('button', { name: group });
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(toggle);
      fireEvent.click(screen.getByRole('link', { name: label }));
      await waitFor(() => expect(screen.getByRole('heading', { name: label })).toHaveFocus());
      expect(screen.queryByTestId('sidebar-drawer')).not.toBeInTheDocument();
    }
  );
});
