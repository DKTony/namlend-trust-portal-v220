import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

/**
 * Indeterminate loading for a whole page or panel: a named, polite status with a visible label.
 * Use Skeleton instead when the layout of the coming content is known.
 */
export function PageLoading({
  label = 'Loading…',
  fullScreen = false,
  className,
}: {
  label?: string;
  fullScreen?: boolean;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center justify-center gap-3',
        fullScreen ? 'min-h-screen bg-background' : 'py-20',
        className
      )}
    >
      <Loader2 className="h-8 w-8 text-primary motion-safe:animate-spin" aria-hidden />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}
