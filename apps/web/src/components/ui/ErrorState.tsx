'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}

/**
 * Estado de error con botón de reintento. Requiere contexto cliente (usa `onRetry`
 * en un manejador de eventos), pensado para el patrón `useApi` de client components.
 */
export function ErrorState({
  title = 'Algo salió mal',
  description = 'No se pudo cargar la información. Comprueba tu conexión e inténtalo de nuevo.',
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center gap-3 rounded-card border border-border bg-surface p-8 text-center',
        className,
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-danger/15 text-danger">
        <AlertTriangle className="size-6" aria-hidden />
      </span>
      <div className="flex flex-col gap-1">
        <p className="font-display text-base font-semibold text-text">{title}</p>
        <p className="text-sm text-text-muted">{description}</p>
      </div>
      {onRetry ? (
        <Button type="button" variant="secondary" size="sm" onClick={onRetry} className="mt-2">
          <RefreshCw className="size-4" aria-hidden />
          Reintentar
        </Button>
      ) : null}
    </div>
  );
}
