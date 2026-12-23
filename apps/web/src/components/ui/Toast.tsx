'use client';

import { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useToastStore, type ToastItem, type ToastVariant } from './useToast';

const ICON_BY_VARIANT: Record<ToastVariant, LucideIcon> = {
  default: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: XCircle,
};

const ICON_COLOR_BY_VARIANT: Record<ToastVariant, string> = {
  default: 'text-text-muted',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
};

const BORDER_BY_VARIANT: Record<ToastVariant, string> = {
  default: 'border-border',
  success: 'border-success/30',
  warning: 'border-warning/30',
  danger: 'border-danger/30',
};

export function Toast({ id, title, description, variant, duration }: ToastItem) {
  const dismiss = useToastStore((state) => state.dismiss);

  useEffect(() => {
    if (duration <= 0) return;
    const timeout = setTimeout(() => dismiss(id), duration);
    return () => clearTimeout(timeout);
  }, [id, duration, dismiss]);

  const Icon = ICON_BY_VARIANT[variant];

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'pointer-events-auto flex w-full max-w-sm animate-toast-in items-start gap-3 rounded-card border bg-surface-elevated p-4 shadow-lg',
        BORDER_BY_VARIANT[variant],
      )}
    >
      <Icon className={cn('mt-0.5 size-5 shrink-0', ICON_COLOR_BY_VARIANT[variant])} aria-hidden />
      <div className="flex-1 text-sm">
        <p className="font-medium text-text">{title}</p>
        {description ? <p className="mt-0.5 text-text-muted">{description}</p> : null}
      </div>
      <button
        type="button"
        onClick={() => dismiss(id)}
        aria-label="Descartar notificación"
        className="text-text-muted transition-colors hover:text-text"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
