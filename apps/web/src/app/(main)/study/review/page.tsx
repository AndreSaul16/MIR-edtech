'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { useStudyStore } from '@/stores/studyStore';
import type { FsrsRating, ReviewCard as ReviewCardData } from '@/lib/schemas/study';
import { ReviewCard } from '@/components/study/ReviewCard';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';

export default function ReviewPage() {
  const dailyPlan = useStudyStore((s) => s.dailyPlan);
  const loading = useStudyStore((s) => s.loading);
  const fetchToday = useStudyStore((s) => s.fetchToday);
  const submitReview = useStudyStore((s) => s.submitReview);

  // Cola local de la sesión (independiente del plan, que se muta optimistamente).
  const [queue, setQueue] = useState<ReviewCardData[] | null>(null);
  const [index, setIndex] = useState(0);
  const [reviewed, setReviewed] = useState(0);
  const shownAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (dailyPlan === null && !loading) {
      void fetchToday();
    }
  }, [dailyPlan, loading, fetchToday]);

  // Congela la cola de la sesión una sola vez cuando llega el plan.
  useEffect(() => {
    if (dailyPlan && queue === null) {
      setQueue([...dailyPlan.due_reviews, ...dailyPlan.new_cards]);
    }
  }, [dailyPlan, queue]);

  useEffect(() => {
    shownAtRef.current = Date.now();
  }, [index]);

  const current = queue?.[index];

  async function handleRate(rating: FsrsRating) {
    if (!current) return;
    const elapsed_ms = Date.now() - shownAtRef.current;
    setReviewed((n) => n + 1);
    setIndex((i) => i + 1);
    await submitReview({
      card_id: current.card_id,
      item_id: current.item_id,
      rating,
      elapsed_ms,
    });
  }

  if (queue === null) {
    return (
      <div className="mx-auto max-w-2xl">
        <p className="text-text-muted">Cargando repasos…</p>
      </div>
    );
  }

  const total = queue.length;
  const done = index >= total;

  if (total === 0 || done) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 py-16 text-center">
        <CheckCircle2 className="size-16 text-success" aria-hidden />
        <h1 className="font-display text-2xl font-bold text-text">
          {total === 0 ? 'Nada que repasar' : '¡Sesión completada!'}
        </h1>
        <p className="text-text-muted">
          {total === 0
            ? 'No tienes tarjetas pendientes ahora mismo.'
            : `Has repasado ${reviewed} ${reviewed === 1 ? 'tarjeta' : 'tarjetas'}.`}
        </p>
        <Link
          href="/today"
          className="rounded-button bg-primary px-6 py-3 font-medium text-primary-foreground hover:bg-primary-dark"
        >
          Volver a Hoy
        </Link>
      </div>
    );
  }

  const progress = Math.round((index / total) * 100);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-sm text-text-muted">
          <span>
            Tarjeta {index + 1} de {total}
          </span>
          <span>{progress}%</span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-surface-elevated"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progreso de la sesión de repaso"
        >
          <div
            className="h-full bg-accent transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {current ? (
        <ReviewCard card={current} onRate={handleRate} />
      ) : (
        <Card>
          <CardTitle>Sin tarjeta</CardTitle>
          <CardDescription>No hay tarjeta activa.</CardDescription>
        </Card>
      )}
    </div>
  );
}
