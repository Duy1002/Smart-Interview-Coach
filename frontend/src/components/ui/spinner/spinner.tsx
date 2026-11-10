import * as React from 'react';
import { LoaderCircle } from 'lucide-react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../../utils/cn';

const spinnerVariants = cva('animate-spin text-current', {
  variants: {
    size: {
      default: 'h-4 w-4',
      sm: 'h-3 w-3',
      lg: 'h-6 w-6',
      xl: 'h-8 w-8',
    },
  },
  defaultVariants: {
    size: 'default',
  },
});

export interface SpinnerProps
  extends React.HTMLAttributes<SVGElement>,
    VariantProps<typeof spinnerVariants> {}

export const Spinner = ({ className, size, ...props }: SpinnerProps) => {
  return (
    <LoaderCircle
      className={cn(spinnerVariants({ size, className }))}
      aria-hidden="true"
      {...props}
    />
  );
};

