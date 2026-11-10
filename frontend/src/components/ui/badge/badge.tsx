import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../../utils/cn';

const badgeVariants = cva(
  'inline-flex items-center rounded-lg px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-blue-600 text-white',
        secondary: 'border-transparent bg-slate-800 text-slate-300',
        destructive: 'border-transparent bg-rose-950/80 text-rose-300 border border-rose-800/60',
        outline: 'border border-slate-700 text-slate-300',
        success: 'border-transparent bg-emerald-950/80 text-emerald-300 border border-emerald-800/60',
        warning: 'border-transparent bg-amber-950/80 text-amber-300 border border-amber-800/60',
        subtle: 'border-transparent bg-slate-900/80 text-slate-400',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
