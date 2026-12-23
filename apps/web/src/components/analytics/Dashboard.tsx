'use client';

import { useEffect, useState } from 'react';
import { Clock, Target, Repeat2, Timer } from 'lucide-react';
import { getAnalyticsDashboard } from '@/lib/api/analytics';
import { ApiError } from '@/lib/api/client';
import type { AnalyticsDashboard } from '@/lib/schemas/analytics';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { Heatmap } from './Heatmap';
import { MasteryTrend } from './MasteryTrend';
import { StudyTimeChart } from './StudyTimeChart';
import { MIRPrediction } from './MIRPrediction';

function formatHours(minutes: number): string {
  return `${(minutes / 60).toFixed(1)} h`;
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-40" />
      <Skeleton className="h-32" />
      <Skeleton className="h-48" />
    </div>
  );
}

/** Dashboard "Tu evolución": tiempo de estudio, precisión, heatmap, tendencia y predicción MIR. */
export function Dashboard() {
  const [data, setData] = useState<AnalyticsDashboard | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getAnalyticsDashboard()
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

  if (loading) return <DashboardSkeleton />;

  if (error) {
    return (
      <ErrorState
        description={
          error instanceof ApiError
            ? error.message
            : 'No se pudo cargar tu dashboard de evolución.'
        }
        onRetry={() => setReloadKey((k) => k + 1)}
      />
    );
  }

  if (!data) return null;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard
          label="Estudio (semana)"
          value={formatHours(data.study_time_week_minutes)}
          icon={Clock}
        />
        <StatCard
          label="Precisión"
          value={`${Math.round(data.accuracy_rate * 100)}%`}
          icon={Target}
        />
        <StatCard
          label="Retención (FSRS)"
          value={`${Math.round(data.retention_rate * 100)}%`}
          icon={Repeat2}
        />
        <StatCard
          label="Tiempo medio resp."
          value={`${(data.avg_response_time_ms / 1000).toFixed(1)} s`}
          icon={Timer}
        />
      </div>

      <Card>
        <CardTitle>Predicción de nota MIR</CardTitle>
        <CardDescription className="mb-3">
          Estimación basada en θ del examen adaptativo y tu diagnóstico DKT.
        </CardDescription>
        <MIRPrediction prediction={data.prediction} />
      </Card>

      <Card>
        <CardTitle>Actividad reciente</CardTitle>
        <CardDescription className="mb-3">Últimas 12 semanas de estudio.</CardDescription>
        <Heatmap days={data.heatmap} />
      </Card>

      <Card>
        <CardTitle>Tendencia de dominio</CardTitle>
        <CardDescription className="mb-3">
          Evolución de p_mastery por especialidad (DKT/BKT).
        </CardDescription>
        <MasteryTrend points={data.mastery_trend} />
      </Card>

      <Card>
        <CardTitle>Tiempo por especialidad</CardTitle>
        <CardDescription className="mb-3">Distribución de tu tiempo de estudio.</CardDescription>
        <StudyTimeChart data={data.specialty_time} />
      </Card>
    </div>
  );
}
