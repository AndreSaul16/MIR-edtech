'use client';

import { useEffect, useState } from 'react';
import { TrendingUp, TrendingDown, CalendarRange, Sparkles } from 'lucide-react';
import { getWeeklyReport } from '@/lib/api/analytics';
import { ApiError } from '@/lib/api/client';
import type { WeeklyReport as WeeklyReportData } from '@/lib/schemas/analytics';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { cn } from '@/lib/utils/cn';

function formatDateRange(start: string, end: string): string {
  const fmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });
  return `${fmt.format(new Date(`${start}T00:00:00`))} – ${fmt.format(new Date(`${end}T00:00:00`))}`;
}

function DeltaBadge({ delta, suffix = '' }: { delta: number; suffix?: string }) {
  const positive = delta >= 0;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-xs font-medium',
        positive ? 'text-success' : 'text-danger',
      )}
    >
      {positive ? (
        <TrendingUp className="size-3.5" aria-hidden />
      ) : (
        <TrendingDown className="size-3.5" aria-hidden />
      )}
      {positive ? '+' : ''}
      {delta}
      {suffix} vs. semana anterior
    </span>
  );
}

function ReportSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-8 w-48" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-40" />
    </div>
  );
}

/** Reporte semanal automático (RF-83): delta vs semana anterior, sin comparar con cohorte. */
export function WeeklyReport() {
  const [data, setData] = useState<WeeklyReportData | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getWeeklyReport()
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

  if (loading) return <ReportSkeleton />;

  if (error) {
    return (
      <ErrorState
        description={
          error instanceof ApiError ? error.message : 'No se pudo cargar tu reporte semanal.'
        }
        onRetry={() => setReloadKey((k) => k + 1)}
      />
    );
  }

  if (!data) return null;

  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-center gap-2 text-sm text-text-muted">
        <CalendarRange className="size-4" aria-hidden />
        {formatDateRange(data.week_start, data.week_end)}
      </p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="flex flex-col gap-2">
          <span className="text-sm font-medium text-text-muted">Tiempo de estudio</span>
          <span className="font-display text-2xl font-bold text-text">
            {(data.study_time_minutes / 60).toFixed(1)} h
          </span>
          <DeltaBadge delta={Math.round(data.study_time_delta_minutes)} suffix=" min" />
        </Card>
        <Card className="flex flex-col gap-2">
          <span className="text-sm font-medium text-text-muted">Precisión</span>
          <span className="font-display text-2xl font-bold text-text">
            {Math.round(data.accuracy_rate * 100)}%
          </span>
          <DeltaBadge delta={Math.round(data.accuracy_delta * 100)} suffix=" pts" />
        </Card>
        <Card className="flex flex-col gap-2">
          <span className="text-sm font-medium text-text-muted">Tarjetas repasadas</span>
          <span className="font-display text-2xl font-bold text-text">{data.cards_reviewed}</span>
          <DeltaBadge delta={data.cards_reviewed_delta} />
        </Card>
      </div>

      {data.specialties_improved.length > 0 ? (
        <Card>
          <CardTitle>Especialidades que más mejoraron</CardTitle>
          <ul className="mt-3 flex flex-col gap-2">
            {data.specialties_improved.map((item) => (
              <li key={item.specialty} className="flex items-center justify-between text-sm">
                <span className="text-text">{item.specialty}</span>
                <span
                  className={cn(
                    'font-medium',
                    item.delta_p_mastery >= 0 ? 'text-success' : 'text-danger',
                  )}
                >
                  {item.delta_p_mastery >= 0 ? '+' : ''}
                  {Math.round(item.delta_p_mastery * 100)} pts p_mastery
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {data.highlights.length > 0 ? (
        <Card>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="size-5 text-accent" aria-hidden />
            Destacados de la semana
          </CardTitle>
          <CardDescription className="mt-1">
            Comparado únicamente con tu propio historial.
          </CardDescription>
          <ul className="mt-3 flex flex-col gap-2 text-sm text-text">
            {data.highlights.map((highlight) => (
              <li key={highlight} className="flex items-start gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                {highlight}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
