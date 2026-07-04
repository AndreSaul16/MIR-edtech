import type { Metadata } from 'next';
import Link from 'next/link';
import { BookOpen, Sparkles, ClipboardList } from 'lucide-react';
import { serverFetch } from '@/lib/api/server';
import { dailyPlanSchema, type DailyPlan } from '@/lib/schemas/study';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/Card';
import { FatigueIndicator } from '@/components/study/FatigueIndicator';
import { StartReviewButton } from '@/components/study/StartReviewButton';

export const metadata: Metadata = { title: 'Hoy' };

// Server Component: hidrata el plan del día y delega la interactividad a piezas cliente.
export default async function TodayPage() {
  const plan: DailyPlan | null = await serverFetch('study/today', dailyPlanSchema);

  const reviewsCount = plan?.reviews_count ?? plan?.due_reviews.length ?? 0;
  const newCount = plan?.new_count ?? plan?.new_cards.length ?? 0;
  const fatigue = plan?.fatigue_level ?? 'green';
  const estimatedMinutes = plan?.estimated_minutes ?? 0;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold text-text">Tu plan de hoy</h1>
        <p className="text-text-muted">
          {estimatedMinutes > 0
            ? `~${estimatedMinutes} min de estudio estimados`
            : 'Sin sesión programada'}
        </p>
      </div>

      <Card>
        <FatigueIndicator level={fatigue} />
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="size-5 text-primary" aria-hidden />
            Repasos pendientes
          </CardTitle>
          <CardContent className="mt-2 text-4xl font-bold text-text">{reviewsCount}</CardContent>
          <CardDescription className="mt-1">Tarjetas FSRS vencidas hoy</CardDescription>
        </Card>

        <Card>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="size-5 text-accent" aria-hidden />
            Tarjetas nuevas
          </CardTitle>
          <CardContent className="mt-2 text-4xl font-bold text-text">{newCount}</CardContent>
          <CardDescription className="mt-1">Contenido nuevo asignado</CardDescription>
        </Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <StartReviewButton count={reviewsCount + newCount} />
        <Link
          href="/exam"
          className="inline-flex h-14 items-center justify-center gap-2 rounded-button border border-border bg-surface px-6 text-base font-medium text-text transition-colors hover:bg-surface-elevated"
        >
          <ClipboardList className="size-5 text-accent" aria-hidden />
          Ir a examen
        </Link>
      </div>

      {plan === null ? (
        <p className="text-sm text-text-muted">
          No se pudo cargar el plan desde el servidor. Si estás sin conexión, tus repasos se
          sincronizarán al reconectar.
        </p>
      ) : null}
    </div>
  );
}
