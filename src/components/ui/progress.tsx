import * as ProgressPrimitive from '@radix-ui/react-progress';
import * as React from 'react';

import { cn } from '@/lib/utils';

interface ProgressProps extends React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> {
  indicatorClassName?: string;
}

/**
 * The value is forwarded to Radix so the progressbar role carries `aria-valuenow`.
 * Out-of-range values are clamped (Radix would otherwise drop them and log a warning);
 * a missing or non-finite value renders as indeterminate. Give every bar a name with
 * `aria-label` or `aria-labelledby`.
 */
const Progress = React.forwardRef<React.ElementRef<typeof ProgressPrimitive.Root>, ProgressProps>(
  ({ className, value, max = 100, indicatorClassName, ...props }, ref) => {
    const clamped =
      typeof value === 'number' && Number.isFinite(value)
        ? Math.min(Math.max(value, 0), max)
        : null;
    const percent = clamped === null ? 0 : (clamped / max) * 100;
    return (
      <ProgressPrimitive.Root
        ref={ref}
        value={clamped}
        max={max}
        className={cn('relative h-4 w-full overflow-hidden rounded-full bg-secondary', className)}
        {...props}
      >
        <ProgressPrimitive.Indicator
          className={cn('h-full w-full flex-1 bg-primary transition-all', indicatorClassName)}
          style={{ transform: `translateX(-${100 - percent}%)` }}
        />
      </ProgressPrimitive.Root>
    );
  }
);
Progress.displayName = ProgressPrimitive.Root.displayName;

export { Progress };
