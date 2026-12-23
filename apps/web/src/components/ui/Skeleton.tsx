import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils/cn';

/** Placeholder de carga con efecto shimmer. Úsalo mientras se resuelve un fetch. */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={cn(
        'relative overflow-hidden rounded-button bg-surface-elevated',
        'before:absolute before:inset-0 before:-translate-x-full before:animate-shimmer',
        'before:bg-gradient-to-r before:from-transparent before:via-white/10 before:to-transparent',
        className,
      )}
      {...props}
    />
  );
}
