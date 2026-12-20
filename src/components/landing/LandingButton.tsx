import { cn } from '@/lib/utils';
import React from 'react';

interface LandingButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost';
  children: React.ReactNode;
  fullWidth?: boolean;
}

const LandingButton: React.FC<LandingButtonProps> = ({
  variant = 'primary',
  children,
  className = '',
  fullWidth = false,
  ...props
}) => {
  let variantClass = '';
  if (variant === 'primary') {
    variantClass =
      'rounded-xl bg-primary text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover';
  } else if (variant === 'secondary') {
    variantClass =
      'rounded-xl border border-primary/35 bg-white text-foreground transition-colors hover:bg-muted';
  } else {
    variantClass = 'bg-transparent font-sans text-foreground hover:bg-muted';
  }

  return (
    <button
      className={cn(
        'relative px-6 py-3 font-semibold flex items-center justify-center gap-2',
        fullWidth && 'w-full',
        variantClass,
        'rounded-xl motion-safe:transition-transform motion-safe:duration-200 motion-safe:active:scale-[0.98]',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};

export default LandingButton;
