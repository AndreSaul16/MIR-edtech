'use client';

import { useEffect, useState } from 'react';
import { Flame, Snowflake, Trophy } from 'lucide-react';
import { getStreak, freezeStreak } from '@/lib/api/gamification';
import { ApiError } from '@/lib/api/client';
import type { Streak } from '@/lib/schemas/gamification';
import { useGamificationStore } from '@/stores/gamificationStore';
import { Card, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';

/** Racha diaria con freeze (RF-38): 1 freeze/día, automático si fatiga=red. */
export function StreakCounter() {
  const [data, setData] = useState<Streak | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [freezing, setFreezing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const setStreak = useGamificationStore((state) => state.setStreak);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getStreak()
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setStreak(result);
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

  const handleFreeze = async () => {
    setFreezing(true);
    try {
      const result = await freezeStreak();
      setData(result);
      setStreak(result);
    } catch {
      // Silencioso: el botón vuelve a habilitarse y el usuario puede reintentar.
    } finally {
      setFreezing(false);
    }
  };

  if (loading) return <Skeleton className="h-32" />;

  if (error) {
    return (
      <ErrorState
        description={error instanceof ApiError ? error.message : 'No se pudo cargar tu racha.'}
        onRetry={() => setReloadKey((k) => k + 1)}
      />
    );
  }

  if (!data) return null;

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle className="flex items-center gap-2 text-base">
        <Flame className="size-5 text-warning" aria-hidden />
        Racha diaria
      </CardTitle>
      <div className="flex items-baseline gap-2">
        <span className="font-display text-3xl font-bold text-text">{data.current_days}</span>
        <span className="text-sm text-text-muted">días seguidos</span>
      </div>
      <p className="flex items-center gap-1.5 text-xs text-text-muted">
        <Trophy className="size-3.5" aria-hidden />
        Récord: {data.longest_days} días
      </p>
      {data.freeze_auto_applied ? (
        <p className="text-xs text-accent">
          Tu racha se congeló automáticamente hoy por fatiga alta.
        </p>
      ) : (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleFreeze}
          disabled={!data.freeze_available || freezing}
          className="w-fit"
        >
          <Snowflake className="size-4" aria-hidden />
          {data.freeze_available ? 'Congelar racha de hoy' : 'Freeze ya usado hoy'}
        </Button>
      )}
    </Card>
  );
}
