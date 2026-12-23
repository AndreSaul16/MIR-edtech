'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { Button } from '@/components/ui/Button';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { Progress } from '@/components/ui/Progress';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils/cn';

/** Paso 3: assessment inicial de 20-30 ítems variados (RF-64). No punitivo. */
export function AssessmentStep() {
  const {
    assessmentItems,
    currentItemIndex,
    responses,
    result,
    loading,
    error,
    startAssessment,
    answerCurrentItem,
    submitAssessment,
    completeOnboarding,
  } = useOnboardingStore();

  const [selected, setSelected] = useState<string | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    if (assessmentItems.length === 0 && !loading && !error) {
      void startAssessment();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    startedAtRef.current = Date.now();
    setSelected(null);
  }, [currentItemIndex]);

  const currentItem = assessmentItems[currentItemIndex];
  const answeredCount = responses.length;
  const totalItems = assessmentItems.length;
  const allAnswered = totalItems > 0 && answeredCount >= totalItems;
  const isLastItem = currentItemIndex >= totalItems - 1;

  function handleSelect(optionId: string) {
    setSelected(optionId);
    const elapsed = Date.now() - startedAtRef.current;
    answerCurrentItem(optionId, elapsed);
  }

  async function handleFinish() {
    setFinishing(true);
    const ok = await submitAssessment();
    if (ok) await completeOnboarding();
    setFinishing(false);
  }

  if (loading && assessmentItems.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    );
  }

  if (error && assessmentItems.length === 0) {
    return <ErrorState description={error} onRetry={() => void startAssessment()} />;
  }

  if (result) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-accent/15 text-accent">
            <CheckCircle2 className="size-6" aria-hidden />
          </span>
          <h2 className="font-display text-xl font-semibold text-text">
            ¡Punto de partida establecido!
          </h2>
          <p className="text-sm text-text-muted">
            Esto no puntúa para nada — es solo tu línea base para medir tu progreso.
          </p>
        </div>

        <Card className="flex flex-col gap-3">
          <CardTitle>Tu dominio inicial por especialidad</CardTitle>
          {result.baseline.per_specialty.map((specialty) => (
            <div key={specialty.specialty_id} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-sm">
                <span className="text-text">{specialty.code}</span>
                <span className="text-text-muted">{Math.round(specialty.p_mastery * 100)}%</span>
              </div>
              <Progress value={specialty.p_mastery * 100} label={`Dominio en ${specialty.code}`} />
            </div>
          ))}
        </Card>

        {result.recommendations.length > 0 ? (
          <CardDescription>{result.recommendations[0]?.reason}</CardDescription>
        ) : null}

        <Button
          type="button"
          onClick={() => {
            window.location.href = '/today';
          }}
          className="w-full"
        >
          Ir a mi plan de hoy
        </Button>
      </div>
    );
  }

  if (!currentItem) {
    return <ErrorState description="No hay preguntas disponibles" onRetry={() => void startAssessment()} />;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-text">Assessment inicial</h2>
          <span className="text-sm text-text-muted">
            {Math.min(currentItemIndex + 1, totalItems)} / {totalItems}
          </span>
        </div>
        <Progress value={answeredCount} max={totalItems} label="Progreso del assessment" />
        <p className="text-sm text-text-muted">
          Conozcamos tu punto de partida — no hay respuestas "malas".
        </p>
      </div>

      <Card className="flex flex-col gap-4">
        {currentItem.specialty ? <Badge variant="primary">{currentItem.specialty}</Badge> : null}
        <p className="text-base text-text">{currentItem.stem}</p>
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="Opciones de respuesta">
          {currentItem.options.map((option) => {
            const isSelected = selected === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => handleSelect(option.id)}
                className={cn(
                  'rounded-button border px-4 py-3 text-left text-sm transition-colors',
                  isSelected
                    ? 'border-primary bg-primary/10 text-text'
                    : 'border-border bg-surface-elevated text-text hover:border-primary/50',
                )}
              >
                {option.text}
              </button>
            );
          })}
        </div>
      </Card>

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      {allAnswered && isLastItem ? (
        <Button type="button" onClick={handleFinish} disabled={finishing} className="w-full">
          {finishing ? 'Calculando tu punto de partida…' : 'Finalizar assessment'}
        </Button>
      ) : null}
    </div>
  );
}
