import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

type Size = 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<Size, string> = {
  sm: 'size-4',
  md: 'size-6',
  lg: 'size-10',
};

export interface SpinnerProps {
  size?: Size;
  className?: string;
  label?: string;
}

export function Spinner({ size = 'md', className, label = 'Cargando' }: SpinnerProps) {
  return (
    <span role="status" className="inline-flex">
      <Loader2 className={cn('animate-spin text-primary', SIZE_CLASSES[size], className)} aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}
