'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { GraduationCap, Timer, Trophy } from 'lucide-react';
import type {
  AnswerFeedback,
  ExamMode,
  ExamSession,
} from '@/lib/schemas/exam';
import { startExamSession } from '@/lib/api/exam';
import { QuestionCard } from '@/components/exam/QuestionCard';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';

type Phase = 'select-mode' | 'in-progress' | 'finished';

export default function ExamPage() {
  const [phase, setPhase] = useState<Phase>('select-mode');
  const [mode, setMode] = useState<ExamMode>('tutor');
  const [session, setSession] = useState<ExamSession | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownAtRef = useRef<number>(Date.now());

  const question = session?.questions[index] ?? null;
  const total = session?.questions.length ?? 0;
  const selectedId = question ? (selected[question.id] ?? null) : null;
  const locked = feedback !== null; // en tutor, tras confirmar

  async function beginExam(chosen: ExamMode) {
    setLoading(true);
    setError(null);
    try {
      const s = await startExamSession(chosen);
      setSession(s);
      setMode(chosen);
      setIndex(0);
      setSelected({});
      setFeedback(null);
      setPhase('in-progress');
      shownAtRef.current = Date.now();
    } catch {
      setError('No se pudo iniciar el examen. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  }

  // React Compiler memoiza automáticamente; no usamos useCallback manual.
  function handleSelect(optionId: string) {
    if (!question || locked) return;
    setSelected((prev) => ({ ...prev, [question.id]: optionId }));
  }

  function advance() {
    setFeedback(null);
    if (index + 1 >= total) {
      setPhase('finished');
    } else {
      setIndex((i) => i + 1);
      shownAtRef.current = Date.now();
    }
  }

  function confirm() {
    if (!question || !selectedId) return;
    // Modo tutor: revela feedback inmediato. Modo simulacro: avanza sin feedback.
    if (mode === 'tutor' && !feedback) {
      const correctId = question.correct_option_id;
      if (correctId) {
        setFeedback({
          question_id: question.id,
          correct: selectedId === correctId,
          correct_option_id: correctId,
          explanation: question.explanation,
        });
        return;
      }
    }
    advance();
  }

  // Enter confirma/avanza durante el examen.
  useEffect(() => {
    if (phase !== 'in-progress') return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Enter') {
        event.preventDefault();
        if (feedback) advance();
        else confirm();
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [phase, feedback, confirm, advance]);

  // -------- Selección de modo --------
  if (phase === 'select-mode') {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <h1 className="font-display text-2xl font-bold text-text">Practicar examen</h1>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => beginExam('tutor')}
            className="flex flex-col gap-2 rounded-card border border-border bg-surface p-6 text-left transition-colors hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-accent"
          >
            <GraduationCap className="size-8 text-accent" aria-hidden />
            <span className="font-display text-lg font-semibold text-text">Modo tutor</span>
            <span className="text-sm text-text-muted">
              Feedback y explicación inmediatos tras cada pregunta.
            </span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => beginExam('simulacro')}
            className="flex flex-col gap-2 rounded-card border border-border bg-surface p-6 text-left transition-colors hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Timer className="size-8 text-primary" aria-hidden />
            <span className="font-display text-lg font-semibold text-text">Modo simulacro</span>
            <span className="text-sm text-text-muted">
              Sin feedback hasta el final. Condiciones de examen.
            </span>
          </button>
        </div>
        {loading ? <p className="text-sm text-text-muted">Preparando preguntas…</p> : null}
      </div>
    );
  }

  // -------- Resultados --------
  if (phase === 'finished' && session) {
    const correct = session.questions.reduce((acc, q) => {
      const chosen = selected[q.id];
      return acc + (chosen && q.correct_option_id && chosen === q.correct_option_id ? 1 : 0);
    }, 0);
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;

    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 py-16 text-center">
        <Trophy className="size-16 text-accent" aria-hidden />
        <h1 className="font-display text-2xl font-bold text-text">Examen finalizado</h1>
        <p className="text-4xl font-bold text-text">
          {correct} / {total}
        </p>
        <p className="text-text-muted">{pct}% de aciertos</p>
        <div className="mt-2 flex gap-3">
          <Button onClick={() => setPhase('select-mode')}>Nuevo examen</Button>
          <Link
            href="/today"
            className="inline-flex h-11 items-center rounded-button border border-border bg-surface px-5 font-medium text-text hover:bg-surface-elevated"
          >
            Volver a Hoy
          </Link>
        </div>
      </div>
    );
  }

  // -------- En curso --------
  if (!question) return null;
  const progress = Math.round((index / total) * 100);
  const canConfirm = selectedId !== null;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-sm text-text-muted">
          <span className="flex items-center gap-2">
            {mode === 'tutor' ? (
              <GraduationCap className="size-4 text-accent" aria-hidden />
            ) : (
              <Timer className="size-4 text-primary" aria-hidden />
            )}
            {mode === 'tutor' ? 'Modo tutor' : 'Modo simulacro'}
          </span>
          <span>
            Pregunta {index + 1} de {total}
          </span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-surface-elevated"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progreso del examen"
        >
          <div className="h-full bg-accent transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <QuestionCard
        question={question}
        selectedId={selectedId}
        feedback={feedback}
        locked={locked}
        onSelect={handleSelect}
      />

      <div className="flex items-center justify-between">
        <p className="text-xs text-text-muted">
          Teclas 1-{question.options.length} para elegir · Enter para{' '}
          {feedback ? 'continuar' : 'confirmar'}
        </p>
        {feedback ? (
          <Button onClick={advance}>
            {index + 1 >= total ? 'Ver resultados' : 'Siguiente'}
          </Button>
        ) : (
          <Button
            onClick={confirm}
            disabled={!canConfirm}
            className={cn(!canConfirm && 'opacity-50')}
          >
            {mode === 'tutor' ? 'Confirmar' : index + 1 >= total ? 'Finalizar' : 'Siguiente'}
          </Button>
        )}
      </div>
    </div>
  );
}
