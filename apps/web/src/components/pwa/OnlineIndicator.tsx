'use client';

import { CloudOff, RefreshCw } from 'lucide-react';
import { useStudyStore } from '@/stores/studyStore';
import { cn } from '@/lib/utils/cn';

/** Indica estado offline y nº de mutaciones pendientes de sincronizar. */
export function OnlineIndicator() {
  const isOnline = useStudyStore((s) => s.isOnline);
  const offlineQueue = useStudyStore((s) => s.offlineQueue);

  if (isOnline && offlineQueue === 0) return null;

  return (
    <div
      role="status"
      className={cn(
        'flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium',
        isOnline ? 'bg-accent/15 text-accent' : 'bg-warning/15 text-warning',
      )}
    >
      {isOnline ? (
        <RefreshCw className="size-3.5" aria-hidden />
      ) : (
        <CloudOff className="size-3.5" aria-hidden />
      )}
      <span>
        {isOnline
          ? `Sincronizando ${offlineQueue}…`
          : `Sin conexión${offlineQueue > 0 ? ` · ${offlineQueue} en cola` : ''}`}
      </span>
    </div>
  );
}
