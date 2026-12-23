'use client';

import { useEffect, useState } from 'react';
import { Zap } from 'lucide-react';
import { getXp } from '@/lib/api/gamification';
import { ApiError } from '@/lib/api/client';
import type { Xp } from '@/lib/schemas/gamification';
import { useGamificationStore } from '@/stores/gamificationStore';
import { Card, CardTitle } from '@/components/ui/Card';
import { Progress } from '@/components/ui/Progress';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { Tooltip } from '@/components/ui/Tooltip';

/** Barra de XP y nivel (RF-41, RF-42): niveles personales, sin leaderboards crudos. */
export function XPBar() {
  const [data, setData] = useState<Xp | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const setXp = useGamificationStore((state) => state.setXp);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getXp()
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setXp(result);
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

  if (loading) return <Skeleton className="h-32" />;

  if (error) {
    return (
      <ErrorState
        description={error instanceof ApiError ? error.message : 'No se pudo cargar tu XP.'}
        onRetry={() => setReloadKey((k) => k + 1)}
      />
    );
  }

  if (!data) return null;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <Zap className="size-5 text-primary" aria-hidden />
          Nivel {data.level}
        </CardTitle>
        {data.recent_gains.length > 0 ? (
          <Tooltip
            content={
              <span className="flex flex-col gap-0.5">
                {data.recent_gains.slice(0, 3).map((gain) => (
                  <span key={`${gain.reason}-${gain.date}`}>
                    +{gain.amount} XP · {gain.reason}
                  </span>
                ))}
              </span>
            }
          >
            <span className="text-xs text-text-muted underline decoration-dotted">
              Últimas ganancias
            </span>
          </Tooltip>
        ) : null}
      </div>
      <Progress
        value={data.xp_into_level}
        max={data.xp_for_next_level}
        label={`Progreso al nivel ${data.level + 1}`}
      />
      <p className="text-xs text-text-muted">
        {data.xp_into_level} / {data.xp_for_next_level} XP · {data.total_xp} XP totales
      </p>
    </Card>
  );
}
