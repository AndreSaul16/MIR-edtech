import type { Metadata } from 'next';
import { Flame, Clock, Target, Award } from 'lucide-react';
import { serverFetch } from '@/lib/api/server';
import { personalBestSchema, type PersonalBest } from '@/lib/schemas/personalBest';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { TrendBadge } from '@/components/profile/TrendBadge';

export const metadata: Metadata = { title: 'Récord personal' };

function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

// Server Component. ADR-010: auto-comparación — el usuario compite contra su yo del pasado.
export default async function PersonalBestPage() {
  const data: PersonalBest | null = await serverFetch('me/personal-best', personalBestSchema);

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-4 font-display text-2xl font-bold text-text">Tu récord personal</h1>
        <Card>
          <CardDescription>
            Aún no hay suficientes datos para comparar tu progreso. Sigue estudiando y aquí verás
            tu evolución frente a tu yo del pasado.
          </CardDescription>
        </Card>
      </div>
    );
  }

  const weekVsHistory = data.accuracy_last_week - data.accuracy_historical;
  const deltaLabel = `${weekVsHistory >= 0 ? '+' : ''}${Math.round(weekVsHistory * 100)} pts`;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold text-text">Tu récord personal</h1>
        <p className="text-text-muted">
          Compites contra tu yo del pasado, no contra nadie más.
        </p>
      </div>

      {/* Accuracy: última semana vs histórica */}
      <Card>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Target className="size-5 text-primary" aria-hidden />
            Precisión
          </CardTitle>
          <TrendBadge trend={data.trend} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4">
          <div>
            <p className="text-sm text-text-muted">Última semana</p>
            <p className="text-3xl font-bold text-text">{pct(data.accuracy_last_week)}</p>
          </div>
          <div>
            <p className="text-sm text-text-muted">Media histórica</p>
            <p className="text-3xl font-bold text-text-muted">{pct(data.accuracy_historical)}</p>
          </div>
        </div>
        <p
          className={cnDelta(weekVsHistory)}
          aria-label={`Diferencia frente a tu media histórica: ${deltaLabel}`}
        >
          {deltaLabel} frente a tu media
        </p>
      </Card>

      {/* Rachas y récords */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardTitle className="flex items-center gap-2 text-base">
            <Flame className="size-5 text-warning" aria-hidden />
            Racha actual
          </CardTitle>
          <p className="mt-2 text-3xl font-bold text-text">{data.current_streak} d</p>
          <CardDescription className="mt-1">Récord: {data.longest_streak} días</CardDescription>
        </Card>
        <Card>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="size-5 text-accent" aria-hidden />
            Mejor semana
          </CardTitle>
          <p className="mt-2 text-3xl font-bold text-text">{data.best_week_hours} h</p>
          <CardDescription className="mt-1">Horas de estudio</CardDescription>
        </Card>
        <Card>
          <CardTitle className="flex items-center gap-2 text-base">
            <Award className="size-5 text-primary" aria-hidden />
            Mejor θ simulacro
          </CardTitle>
          <p className="mt-2 text-3xl font-bold text-text">
            {data.best_simulacro_theta === null ? '—' : data.best_simulacro_theta.toFixed(2)}
          </p>
          <CardDescription className="mt-1">Estimación de habilidad</CardDescription>
        </Card>
      </div>

      {/* Hitos de auto-mejora */}
      {data.milestones.length > 0 ? (
        <Card>
          <CardTitle>Hitos recientes</CardTitle>
          <ul className="mt-3 flex flex-col gap-3">
            {data.milestones.map((m) => (
              <li key={`${m.date}-${m.type}`} className="flex items-start gap-3">
                <Award className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
                <div>
                  <p className="text-text">{m.label}</p>
                  <p className="text-xs text-text-muted">
                    {m.date}
                    {m.previous_best !== undefined ? ` · anterior: ${m.previous_best}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

/** Clase de color para el delta de precisión (verde si mejora, ámbar si empeora). */
function cnDelta(delta: number): string {
  return delta >= 0
    ? 'mt-3 text-sm font-medium text-success'
    : 'mt-3 text-sm font-medium text-warning';
}
