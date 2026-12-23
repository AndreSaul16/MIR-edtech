'use client';

import { useEffect, useState } from 'react';
import { Award, Lock } from 'lucide-react';
import { getBadges } from '@/lib/api/gamification';
import { ApiError } from '@/lib/api/client';
import type { Badge as BadgeData, BadgeCategory } from '@/lib/schemas/gamification';
import { useGamificationStore } from '@/stores/gamificationStore';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import { Tooltip } from '@/components/ui/Tooltip';
import { cn } from '@/lib/utils/cn';

const CATEGORY_LABELS: Record<BadgeCategory, string> = {
  constancy: 'Constancia',
  mastery: 'Dominio',
  community: 'Comunidad',
  simulacro: 'Simulacro',
};

/**
 * Grid de badges/logros (RF-37). Nota de implementación: sdd-design.md lo marca
 * como componente Server, pero se implementa como Client para reusar el fetcher
 * con fallback demo (`apiFetch`), evitando mezclar `serverFetch` (server-only)
 * en un archivo de datos compartido con los demás widgets del dashboard.
 */
export function BadgeGrid() {
  const [data, setData] = useState<BadgeData[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const setBadges = useGamificationStore((state) => state.setBadges);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getBadges()
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setBadges(result);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err : new Error('Error desconocido'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        description={error instanceof ApiError ? error.message : 'No se pudo cargar tus badges.'}
        onRetry={() => setReloadKey((k) => k + 1)}
      />
    );
  }

  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={Award}
        title="Sin badges todavía"
        description="Sigue estudiando cada día para desbloquear tus primeros logros."
      />
    );
  }

  return (
    <div>
      <CardTitle className="mb-1">Tus badges</CardTitle>
      <CardDescription className="mb-3">
        {data.filter((b) => b.earned).length} de {data.length} conseguidos.
      </CardDescription>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {data.map((badge) => (
          <Tooltip
            key={badge.id}
            content={
              <span className="flex flex-col gap-0.5">
                <span className="font-medium">{badge.name}</span>
                <span>{badge.description}</span>
              </span>
            }
          >
            <Card
              className={cn(
                'flex w-full flex-col items-center gap-2 p-4 text-center',
                !badge.earned && 'opacity-60',
              )}
            >
              <span
                className={cn(
                  'flex size-10 items-center justify-center rounded-full',
                  badge.earned ? 'bg-primary/15 text-primary' : 'bg-surface-elevated text-text-muted',
                )}
              >
                {badge.earned ? (
                  <Award className="size-5" aria-hidden />
                ) : (
                  <Lock className="size-5" aria-hidden />
                )}
              </span>
              <span className="text-xs font-medium text-text">{badge.name}</span>
              <span className="text-[10px] uppercase tracking-wide text-text-muted">
                {CATEGORY_LABELS[badge.category]}
              </span>
            </Card>
          </Tooltip>
        ))}
      </div>
    </div>
  );
}
