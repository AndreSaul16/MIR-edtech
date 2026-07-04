'use client';

import Link from 'next/link';
import { Play } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

/** CTA cliente: navega a la sesión de repaso FSRS. */
export function StartReviewButton({ count }: { count: number }) {
  const disabled = count === 0;
  return (
    <Link
      href="/study/review"
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : undefined}
      className={cn(
        'inline-flex h-14 items-center justify-center gap-2 rounded-button px-8 text-lg font-medium transition-colors',
        'focus-visible:outline-2 focus-visible:outline-accent',
        disabled
          ? 'pointer-events-none bg-surface-elevated text-text-muted opacity-60'
          : 'bg-primary text-primary-foreground hover:bg-primary-dark',
      )}
    >
      <Play className="size-5" aria-hidden />
      {disabled ? 'Sin repasos pendientes' : `Empezar repaso (${count})`}
    </Link>
  );
}
