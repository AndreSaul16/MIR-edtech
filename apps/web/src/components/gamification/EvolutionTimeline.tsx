'use client';

import { useEffect, useState } from 'react';
import { Compass } from 'lucide-react';
import { getEvolutionTimeline } from '@/lib/api/analytics';
import { ApiError } from '@/lib/api/client';
import type { EvolutionTimelineData } from '@/lib/schemas/analytics';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';

const VIEW_WIDTH = 300;
const VIEW_HEIGHT = 100;
const THETA_RANGE: [number, number] = [-2, 2];

function normalizeTheta(theta: number): number {
  const [min, max] = THETA_RANGE;
  return Math.min(1, Math.max(0, (theta - min) / (max - min)));
}

/** "Tu viaje MIR": evolución de θ, dominio medio y XP a lo largo del tiempo. */
export function EvolutionTimeline() {
  const [data, setData] = useState<EvolutionTimelineData | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getEvolutionTimeline()
      .then((result) => {
        if (!cancelled) setData(result);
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

  if (loading) return <Skeleton className="h-48" />;

  if (error) {
    return (
      <ErrorState
        description={
          error instanceof ApiError ? error.message : 'No se pudo cargar tu viaje MIR.'
        }
        onRetry={() => setReloadKey((k) => k + 1)}
      />
    );
  }

  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={Compass}
        title="Tu viaje MIR empieza aquí"
        description="A medida que estudies iremos registrando tu evolución semana a semana."
      />
    );
  }

  const xFor = (index: number) =>
    data.length > 1 ? (index / (data.length - 1)) * VIEW_WIDTH : VIEW_WIDTH / 2;
  const yForRatio = (ratio: number) => VIEW_HEIGHT - ratio * VIEW_HEIGHT;

  const masteryPoints = data
    .map((snap, i) => `${xFor(i)},${yForRatio(snap.avg_p_mastery)}`)
    .join(' ');
  const thetaPoints = data
    .filter((snap) => snap.theta !== null)
    .map((snap, i) => `${xFor(i)},${yForRatio(normalizeTheta(snap.theta ?? 0))}`)
    .join(' ');
  const milestones = data
    .map((snap, index) => ({ ...snap, index }))
    .filter((snap) => snap.milestone !== null);

  return (
    <Card>
      <CardTitle className="flex items-center gap-2">
        <Compass className="size-5 text-accent" aria-hidden />
        Tu viaje MIR
      </CardTitle>
      <CardDescription className="mb-3">
        Dominio medio (BKT/DKT) y habilidad θ estimada por el examen adaptativo.
      </CardDescription>
      <div className="overflow-x-auto">
        <svg
          role="img"
          aria-label="Evolución de tu dominio y habilidad a lo largo del tiempo, con hitos marcados"
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          className="min-w-full"
          preserveAspectRatio="none"
        >
          {milestones.map((m) => (
            <line
              key={m.date}
              x1={xFor(m.index)}
              x2={xFor(m.index)}
              y1={0}
              y2={VIEW_HEIGHT}
              strokeDasharray="3 3"
              className="stroke-border"
            />
          ))}
          <polyline
            points={masteryPoints}
            fill="none"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-accent"
          />
          <polyline
            points={thetaPoints}
            fill="none"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-primary"
          />
          {milestones.map((m) => (
            <circle
              key={`dot-${m.date}`}
              cx={xFor(m.index)}
              cy={yForRatio(m.avg_p_mastery)}
              r={3.5}
              className="fill-warning"
            >
              <title>{m.milestone}</title>
            </circle>
          ))}
        </svg>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-text-muted">
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-accent" aria-hidden />
          Dominio medio
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-primary" aria-hidden />
          Habilidad θ (CAT)
        </li>
        {milestones.length > 0 ? (
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-warning" aria-hidden />
            Hito
          </li>
        ) : null}
      </ul>
      {milestones.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-1 text-xs text-text-muted">
          {milestones.map((m) => (
            <li key={`label-${m.date}`}>
              <span className="text-text">{m.milestone}</span> · {m.date}
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
