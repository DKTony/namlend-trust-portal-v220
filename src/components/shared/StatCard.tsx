import { ThemedCard } from '@/components/ui/ThemedCard';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';
import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  icon: LucideIcon;
  color?: 'black' | 'green' | 'blue' | 'amber' | 'red';
  className?: string;
}

const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subValue,
  icon: Icon,
  color = 'black',
  className,
}) => {
  const colorStyles = {
    black: 'bg-muted text-foreground',
    green: 'bg-green-50  text-green-700 ',
    blue: 'bg-blue-50  text-blue-700 ',
    amber: 'bg-amber-50  text-amber-700 ',
    red: 'bg-red-50  text-red-700 ',
  };

  const iconColorStyles = {
    black: 'text-foreground',
    green: 'text-green-600 ',
    blue: 'text-blue-600 ',
    amber: 'text-amber-600 ',
    red: 'text-red-600 ',
  };

  // The value takes the card's full width and wraps rather than truncating: an amount
  // cut to "N$1,248,3…" is worse than one on two lines, and `title` is not available on touch.
  return (
    <ThemedCard className={className}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <div className={cn('shrink-0 rounded-xl p-2.5', colorStyles[color])} aria-hidden>
          <Icon size={20} className={iconColorStyles[color]} />
        </div>
      </div>
      <p className="mt-2 text-xl font-bold tabular-nums tracking-tight text-foreground [overflow-wrap:anywhere] sm:text-2xl">
        {value}
      </p>
      {subValue && (
        <p className={cn('mt-1 text-xs font-medium', iconColorStyles[color])}>{subValue}</p>
      )}
    </ThemedCard>
  );
};

export default StatCard;
