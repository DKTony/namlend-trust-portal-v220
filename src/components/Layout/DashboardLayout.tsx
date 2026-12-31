import { AdaptiveShell } from '@/components/adaptive';
import { NotificationBell } from '@/components/shared/ApprovalNotifications';
import { NotificationCenter } from '@/components/shared/NotificationCenter';
import { SectionErrorBoundary } from '@/components/system/SectionErrorBoundary';
import { ThemedButton } from '@/components/ui/ThemedButton';
import { getEnabledClientNavItems } from '@/config/clientNav';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useAuth } from '@/hooks/useAuth';
import { useEntitlements } from '@/hooks/useEntitlements';
import { cn } from '@/lib/utils';
import { BellOff } from 'lucide-react';
import React from 'react';
import ThemedSidebar, { MenuItem } from './ThemedSidebar';

interface DashboardLayoutProps {
  children: React.ReactNode;
  activeTab: string;
  onTabChange: (tab: string) => void;
  variant?: 'client' | 'admin';
  menuItems?: MenuItem[];
  title?: string;
  headerActions?: React.ReactNode;
  showNotifications?: boolean;
  userName?: string;
  userEmail?: string;
}

const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  children,
  activeTab,
  onTabChange,
  variant = 'client',
  menuItems,
  title,
  headerActions,
  showNotifications = true,
  userName,
  userEmail,
}) => {
  const { user, signOut } = useAuth();
  const layout = useAdaptiveLayout();
  const { hasFeature } = useEntitlements();

  const displayTitle = title || (variant === 'admin' ? 'Admin Dashboard' : 'Dashboard');
  const finalUserName =
    userName || String(user?.user_metadata?.first_name ?? user?.email?.split('@')[0] ?? 'User');
  const finalUserEmail = userEmail || user?.email;

  const navItems = menuItems ?? (variant === 'client' ? getEnabledClientNavItems(hasFeature) : []);
  const bottomItems = navItems.slice(0, 5);
  const isActive = (id: string) =>
    activeTab === id || (activeTab === 'overview' && id === 'dashboard');

  const sidebarProps = {
    currentPage: activeTab,
    onNavigate: onTabChange,
    variant,
    userName: finalUserName,
    userEmail: finalUserEmail,
    onSignOut: signOut,
    menuItems: navItems,
    title: variant === 'admin' ? 'OG Financial Services Admin' : 'OG Financial Services',
  };

  const header = (
    <header
      className={cn(
        'border-b px-4 py-3 sm:px-5 flex min-h-16 items-center justify-between gap-3 backdrop-blur-md sticky top-0 z-20',
        layout.isCompact && 'pl-16',
        'rounded-2xl border border-border bg-white shadow-[0_12px_32px_rgba(39,79,53,0.06)]',
        'rounded-none border-x-0 border-t-0'
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <h1
          className={cn('truncate text-base font-semibold sm:text-xl', 'font-sans text-foreground')}
        >
          {displayTitle}
        </h1>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {headerActions}
        {showNotifications && (
          <SectionErrorBoundary
            name="notifications"
            fallback={(retry) => (
              <ThemedButton
                variant="ghost"
                size="icon"
                className="h-10 w-10 rounded-full"
                onClick={retry}
                aria-label="Notifications couldn't be loaded. Try again"
                title="Notifications couldn't be loaded. Try again"
              >
                <BellOff className="h-5 w-5 text-muted-foreground" aria-hidden />
              </ThemedButton>
            )}
          >
            {variant === 'admin' ? <NotificationBell /> : <NotificationCenter />}
          </SectionErrorBoundary>
        )}
      </div>
    </header>
  );

  // In constrained landscape (short viewport, wider than tall) the bottom nav
  // would eat ~84px of a ~375px-tall screen — hide it; the drawer stays
  // available. Passing undefined also drops AdaptiveShell's bottom padding.
  const hideBottomNav = layout.height < 500 && layout.width > layout.height;

  const bottomNavigation =
    variant === 'client' && !hideBottomNav && bottomItems.length > 0 ? (
      <nav
        aria-label="Quick navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/95 px-2 pb-safe pt-2 backdrop-blur-xl"
      >
        <div className="mx-auto flex max-w-md gap-1">
          {bottomItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={cn(
                  'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-current motion-reduce:transition-none',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="h-4 w-4" />
                <span className="leading-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    ) : undefined;

  return (
    <AdaptiveShell
      className={cn('motion-safe:transition-colors motion-safe:duration-500', 'bg-background')}
      sidebar={<ThemedSidebar {...sidebarProps} displayMode="sidebar" />}
      rail={<ThemedSidebar {...sidebarProps} displayMode="rail" />}
      mobileNavigation={<ThemedSidebar {...sidebarProps} displayMode="drawer" />}
      header={header}
      bottomNavigation={bottomNavigation}
    >
      {children}
    </AdaptiveShell>
  );
};

export default DashboardLayout;
