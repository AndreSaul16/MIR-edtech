'use client';

import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { getGroupFeed } from '@/lib/api/social';
import type { GroupActivity } from '@/lib/schemas/social';

export interface GroupFeedPanelProps {
  groupId: string;
}

function formatRelative(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  );
}

/** Feed de actividad opt-in del grupo (RF-29): sin notas ni p_mastery individuales. */
export function GroupFeedPanel({ groupId }: GroupFeedPanelProps) {
  const [items, setItems] = useState<GroupActivity[] | null>(null);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(false);
    getGroupFeed(groupId)
      .then((page) => {
        if (!cancelled) setItems(page.data);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [groupId, reloadKey]);

  if (error) {
    return <ErrorState onRetry={() => setReloadKey((key) => key + 1)} description="No se pudo cargar el feed del grupo." />;
  }

  if (items === null) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  if (items.length === 0) {
    return <EmptyState icon={Activity} title="Sin actividad reciente" description="Cuando el grupo estudie, lo verás aquí." />;
  }

  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.id} className="flex items-start gap-3 rounded-button border border-border bg-surface p-3">
          <Activity className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          <div className="flex flex-col">
            <p className="text-sm text-text">{item.message}</p>
            <span className="text-xs text-text-muted">{formatRelative(item.created_at)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
