import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LogOut } from 'lucide-react';

interface SidebarAccountProps {
  compact?: boolean;
  userName: string;
  userEmail?: string;
  onSignOut?: () => void;
}

export function SidebarAccount({ compact, userName, userEmail, onSignOut }: SidebarAccountProps) {
  const avatar = (
    <span
      aria-hidden
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-sm font-bold text-primary-foreground shadow-sm"
    >
      {userName.charAt(0).toUpperCase() || 'U'}
    </span>
  );
  const identity = (
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-semibold text-foreground" title={userName}>
        {userName}
      </p>
      {userEmail && (
        <p className="truncate text-xs font-normal text-muted-foreground" title={userEmail}>
          {userEmail}
        </p>
      )}
    </div>
  );

  if (compact) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          className="mt-2 flex shrink-0 justify-center self-center rounded-xl hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          aria-label="Account menu"
          title="Account menu"
          data-testid="sidebar-account-menu"
        >
          {avatar}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="right"
          align="end"
          sideOffset={12}
          className="w-60 motion-reduce:!animate-none"
          aria-label="Account"
        >
          <DropdownMenuLabel>{identity}</DropdownMenuLabel>
          {onSignOut && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="min-h-11 gap-2"
                data-testid="sidebar-signout"
                onSelect={onSignOut}
              >
                <LogOut size={16} aria-hidden />
                Sign Out
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <div className="mt-2 flex shrink-0 items-center gap-3 rounded-2xl bg-muted p-3">
      {avatar}
      {identity}
      {onSignOut && (
        <button
          type="button"
          onClick={onSignOut}
          className="rounded-lg p-2 text-foreground hover:bg-card focus-visible:ring-2 focus-visible:ring-ring"
          data-testid="sidebar-signout"
          aria-label="Sign Out"
          title="Sign Out"
        >
          <LogOut size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}
