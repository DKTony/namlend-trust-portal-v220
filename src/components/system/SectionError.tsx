import { ThemedButton } from '@/components/ui/ThemedButton';
import { ThemedCard } from '@/components/ui/ThemedCard';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface SectionErrorProps {
  /** What is missing, as a sentence: "Your loans couldn't be loaded". */
  title: string;
  onRetry: () => void;
  className?: string;
}

/** Stands in for one section that failed, so the rest of the page stays usable. */
export function SectionError({ title, onRetry, className }: SectionErrorProps) {
  return (
    <ThemedCard hoverEffect={false} className={className}>
      <div role="alert" className="flex flex-col items-center gap-3 py-4 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[hsl(var(--status-rejected-bg))]">
          <AlertTriangle className="h-5 w-5 text-[hsl(var(--status-rejected))]" aria-hidden />
        </div>
        <div>
          <p className="font-semibold text-foreground">{title}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Try again. If it keeps happening, contact your lender.
          </p>
        </div>
        <ThemedButton variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
          Try again
        </ThemedButton>
      </div>
    </ThemedCard>
  );
}
