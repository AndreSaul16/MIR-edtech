'use client';

import { useEffect, useState } from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { getKnowledgeMap } from '@/lib/api/analytics';
import { ApiError } from '@/lib/api/client';
import type { KnowledgeMap as KnowledgeMapData } from '@/lib/schemas/analytics';
import { Card, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Progress } from '@/components/ui/Progress';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import { cn } from '@/lib/utils/cn';

function masteryColor(pMastery: number): string {
  if (pMastery >= 0.7) return 'text-success';
  if (pMastery >= 0.4) return 'text-warning';
  return 'text-danger';
}

function TrendIcon({ trend }: { trend: number }) {
  if (trend > 0.01) return <TrendingUp className="size-4 text-success" aria-hidden />;
  if (trend < -0.01) return <TrendingDown className="size-4 text-danger" aria-hidden />;
  return <Minus className="size-4 text-text-muted" aria-hidden />;
}

/** Mapa de dominio DKT/BKT por especialidad (ADR-008). Server: knowledge-map/page.tsx. */
export function KnowledgeMap() {
  const [data, setData] = useState<KnowledgeMapData | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getKnowledgeMap()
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
  }, [reloadKey]);

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        description={
          error instanceof ApiError ? error.message : 'No se pudo cargar tu mapa de conocimiento.'
        }
        onRetry={() => setReloadKey((k) => k + 1)}
      />
    );
  }

  if (!data || data.length === 0) {
    return (
      <EmptyState
        title="Aún no hay diagnóstico"
        description="Responde algunas preguntas para que el sistema empiece a estimar tu dominio por especialidad."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {data.map((item) => (
        <Card key={item.specialty_id} className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">{item.specialty}</CardTitle>
            {item.status === 'insufficient_data' ? (
              <Badge variant="outline">Datos insuficientes</Badge>
            ) : (
              <span className="flex items-center gap-1 text-xs text-text-muted">
                <TrendIcon trend={item.trend} />
                {item.observations} respuestas
              </span>
            )}
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="text-text-muted">Dominio estimado</span>
              <span className={cn('font-semibold', masteryColor(item.p_mastery))}>
                {Math.round(item.p_mastery * 100)}%
              </span>
            </div>
            <Progress
              value={item.p_mastery * 100}
              label={`Dominio en ${item.specialty}`}
            />
          </div>
        </Card>
      ))}
    </div>
  );
}
