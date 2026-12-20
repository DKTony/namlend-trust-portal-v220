/**
 * OG Financial Services responsive sidebar.
 */

import { CLIENT_NAV_ITEMS } from '@/config/clientNav';
import { useBrandingSafe } from '@/context/BrandingContext';
import { cn } from '@/lib/utils';
import { SidebarAccount } from './SidebarAccount';
import { SidebarDrawer } from './SidebarDrawer';
import { DEFAULT_BRANDING } from '@/types/branding';
import {
  BarChart3,
  CreditCard,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';

export interface MenuItem {
  id: string;
  label: string;
  icon: React.ComponentType<any>;
}

interface ThemedSidebarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  variant?: 'client' | 'admin';
  userName?: string;
  userEmail?: string;
  onSignOut?: () => void;
  menuItems?: MenuItem[];
  title?: string;
  subtitle?: string;
  displayMode?: 'drawer' | 'rail' | 'sidebar';
}

export const ThemedSidebar: React.FC<ThemedSidebarProps> = ({
  currentPage,
  onNavigate,
  variant = 'client',
  userName = 'Client User',
  userEmail,
  onSignOut,
  menuItems: propMenuItems,
  title = 'OG Financial Services',
  subtitle,
  displayMode = 'drawer',
}) => {
  const { config: brandingConfig } = useBrandingSafe();
  const [failedBrandAssetUrls, setFailedBrandAssetUrls] = useState<string[]>([]);

  useEffect(() => {
    setFailedBrandAssetUrls([]);
  }, [brandingConfig.assets.favicon_url, brandingConfig.assets.logo_url]);

  const defaultAdminMenuItems: MenuItem[] = [
    { icon: LayoutDashboard, label: 'Dashboard', id: 'dashboard' },
    { icon: Users, label: 'Clients', id: 'clients' },
    { icon: Wallet, label: 'Loans', id: 'loans' },
    { icon: CreditCard, label: 'Payments', id: 'payments' },
    { icon: BarChart3, label: 'Reports', id: 'reports' },
    { icon: ShieldCheck, label: 'Security', id: 'security' },
    { icon: Settings, label: 'Settings', id: 'settings' },
  ];

  const menuItems =
    propMenuItems || (variant === 'admin' ? defaultAdminMenuItems : CLIENT_NAV_ITEMS);

  // Use branding config for display values, with prop overrides
  const displayTitle =
    title !== 'OG Financial Services' ? title : brandingConfig.general.company_name;
  const displaySubtitle =
    subtitle || (variant === 'admin' ? 'Admin Portal' : brandingConfig.general.company_tagline);

  const renderBrand = (compact = false) => {
    const configuredAssetUrl = compact
      ? (brandingConfig.assets.favicon_url ?? brandingConfig.assets.logo_url)
      : brandingConfig.assets.logo_url;
    const defaultAssetUrl = compact
      ? (DEFAULT_BRANDING.assets.favicon_url ?? DEFAULT_BRANDING.assets.logo_url)
      : DEFAULT_BRANDING.assets.logo_url;
    const assetUrl = [configuredAssetUrl, defaultAssetUrl].find((candidate): candidate is string =>
      Boolean(candidate && !failedBrandAssetUrls.includes(candidate))
    );
    const showImage = Boolean(assetUrl);

    return (
      <div
        className={cn(
          'flex items-center gap-3',
          compact ? 'mb-4 justify-center' : 'mb-5 mt-2',
          displayMode === 'drawer' && 'pr-9'
        )}
      >
        {showImage ? (
          <img
            src={assetUrl ?? undefined}
            alt={displayTitle}
            style={{
              width: compact ? 40 : Math.min(brandingConfig.assets.logo_width, 180),
              height: compact ? 40 : Math.min(brandingConfig.assets.logo_height, 56),
            }}
            className="min-w-0 object-contain"
            data-testid="sidebar-brand-logo"
            onError={() =>
              assetUrl &&
              setFailedBrandAssetUrls((current) =>
                current.includes(assetUrl) ? current : [...current, assetUrl]
              )
            }
          />
        ) : (
          <div
            className={cn(
              compact ? 'h-10 w-10' : 'w-10 h-10',
              'rounded-xl flex items-center justify-center shadow-lg',
              'rounded-xl bg-[var(--brand-primary)] text-white shadow-sm transition-colors hover:bg-[var(--brand-accent)]'
            )}
            data-testid="sidebar-brand-fallback"
            role="img"
            aria-label={`${displayTitle} fallback mark`}
          >
            <ShieldCheck size={compact ? 20 : 24} className="text-white" />
          </div>
        )}
        {!compact && (brandingConfig.assets.show_company_name_with_logo || !showImage) && (
          <div className="min-w-0">
            <h1
              className={cn('font-bold text-xl truncate', 'font-sans text-[var(--brand-accent)]')}
              title={displayTitle}
            >
              {displayTitle}
            </h1>
            <p
              className={cn('text-xs opacity-60 truncate', 'font-sans text-[var(--brand-accent)]')}
              title={displaySubtitle}
            >
              {displaySubtitle}
            </p>
          </div>
        )}
      </div>
    );
  };

  const renderMenuItems = (compact = false, onSelect?: () => void) => (
    <nav
      aria-label="Main navigation"
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto scrollbar-none',
        !compact && 'gap-1'
      )}
    >
      {menuItems.map((item) => {
        const Icon = item.icon;
        const active =
          currentPage === item.id || (currentPage === 'overview' && item.id === 'dashboard');

        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              onSelect?.();
              onNavigate(item.id);
            }}
            className={cn(
              'flex min-h-11 shrink-0 items-center rounded-xl transition-colors group relative overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current motion-reduce:transition-none',
              compact ? 'justify-center p-3' : 'gap-4 px-4 py-3',
              active
                ? 'rounded-xl bg-[var(--brand-primary)] text-white shadow-md transition-colors hover:bg-[var(--brand-accent)]'
                : 'font-sans text-[var(--brand-accent)] opacity-70 hover:bg-white/5 hover:opacity-100'
            )}
            data-testid={`sidebar-nav-${item.id}`}
            title={item.label}
            aria-label={item.label}
          >
            <div
              className={cn(
                'relative z-10 flex items-center',
                compact ? 'justify-center' : 'gap-4'
              )}
            >
              <Icon size={20} />
              {!compact && <span className="font-medium">{item.label}</span>}
            </div>
            {!active && !compact && (
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full group-hover:translate-x-full motion-safe:transition-transform motion-safe:duration-700 motion-reduce:hidden" />
            )}
          </button>
        );
      })}
    </nav>
  );

  const account = (
    <SidebarAccount
      compact={displayMode === 'rail'}
      userName={userName}
      userEmail={userEmail}
      onSignOut={onSignOut}
    />
  );

  if (displayMode !== 'drawer') {
    const compact = displayMode === 'rail';

    return (
      <aside
        className={cn(
          'flex h-dvh shrink-0 border-r border-border/60 p-3',
          compact ? 'w-20' : 'w-72 p-4'
        )}
        data-testid={compact ? 'sidebar-rail' : 'sidebar-desktop'}
      >
        <div
          className={cn(
            'relative flex h-full w-full flex-col overflow-hidden',
            compact ? 'rounded-2xl p-1' : 'rounded-3xl p-5',
            'rounded-2xl border border-[#DCE8D8] bg-white shadow-[0_12px_32px_rgba(39,79,53,0.06)]'
          )}
        >
          {renderBrand(compact)}
          {renderMenuItems(compact)}
          {account}
        </div>
      </aside>
    );
  }

  return (
    <SidebarDrawer>
      {(onSelect) => (
        <>
          {renderBrand()}
          {renderMenuItems(false, onSelect)}
          {account}
        </>
      )}
    </SidebarDrawer>
  );
};

export default ThemedSidebar;
