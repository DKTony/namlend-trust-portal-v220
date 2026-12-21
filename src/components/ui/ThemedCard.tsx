/**
 * Themed Card Component
 *
 * A card using the immutable OG Financial Services presentation.
 *
 * Cards are static by default: a quiet border, the token radius and no shadow. A card with
 * `onClick` becomes a keyboard-operable button with matched hover, press and focus states.
 *
 * @example
 * ```tsx
 * import { ThemedCard } from '@/components/ui/ThemedCard';
 *
 * // Interactive card with click handler
 * <ThemedCard onClick={() => navigate('/loans/123')} data-testid="loan-card">
 *   <h3>Loan #123</h3>
 *   <p>N$ 15,000.00</p>
 * </ThemedCard>
 *
 * // Static display card (the default)
 * <ThemedCard className="p-8">
 *   <StatDisplay value={42} label="Active Loans" />
 * </ThemedCard>
 * ```
 */

import { cn } from '@/lib/utils';
import React from 'react';

/**
 * Props for {@link ThemedCard}.
 *
 * @prop children - Card content.
 * @prop hoverEffect - Show interactive hover/press styling. Defaults to whether `onClick` is set.
 * @prop onClick - Makes the card a button: role, Tab stop, Enter/Space and a focus ring.
 * @prop data-testid - Forwarded to the root `div` for Playwright/testing-library selectors.
 * Other HTML attributes (role, aria-*, id, style) are forwarded to the root `div` as well.
 */
interface ThemedCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  hoverEffect?: boolean;
  'data-testid'?: string;
}

export const ThemedCard: React.FC<ThemedCardProps> = ({
  children,
  className = '',
  hoverEffect,
  onClick,
  onKeyDown,
  ...rest
}) => {
  const interactive = Boolean(onClick);
  const showHover = hoverEffect ?? interactive;
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (!interactive || event.defaultPrevented || event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.currentTarget.click();
    }
  };
  return (
    <div
      {...(interactive ? { role: 'button', tabIndex: 0 } : {})}
      {...rest}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={cn(
        'relative p-6',
        'rounded-lg border border-border bg-card font-sans text-card-foreground',
        showHover &&
          'cursor-pointer transition-colors hover:border-primary/40 hover:bg-primary/5 motion-safe:active:scale-[0.99]',
        interactive &&
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className
      )}
    >
      <div className="relative z-10 h-full w-full">{children}</div>
    </div>
  );
};

export default ThemedCard;
