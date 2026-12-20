/**
 * Themed Badge Component
 *
 * A small label/tag using the fixed OG identity colours.
 *
 * @example
 * ```tsx
 * import { ThemedBadge } from '@/components/ui/ThemedBadge';
 *
 * // Default badge
 * <ThemedBadge>Active</ThemedBadge>
 *
 * // Destructive badge for overdue status
 * <ThemedBadge variant="destructive">Overdue</ThemedBadge>
 *
 * // Outline badge
 * <ThemedBadge variant="outline">Draft</ThemedBadge>
 * ```
 */

import { cn } from '@/lib/utils';
import React from 'react';
import { BadgeProps } from './badge';

/**
 * Props for {@link ThemedBadge}.
 *
 * @prop variant - Visual style of the badge.
 *   - `'default'` — OG green background (default).
 *   - `'outline'` — Transparent with border.
 *   - `'secondary'` — Muted/secondary colouring.
 *   - `'destructive'` — Red for warnings/errors.
 */
interface ThemedBadgeProps extends Omit<BadgeProps, 'variant'> {
  variant?: 'default' | 'outline' | 'secondary' | 'destructive';
}

const VARIANT_CLASSES: Record<NonNullable<ThemedBadgeProps['variant']>, string> = {
  default: 'border-primary/30 bg-primary/10 text-foreground',
  secondary: 'border-transparent bg-muted text-foreground',
  outline: 'border-border bg-transparent text-foreground',
  destructive: 'border-transparent bg-destructive text-destructive-foreground',
};

export const ThemedBadge: React.FC<ThemedBadgeProps> = ({
  className,
  variant = 'default',
  children,
  ...props
}) => {
  return (
    <div
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
        VARIANT_CLASSES[variant],
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};

export default ThemedBadge;
