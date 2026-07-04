'use client';

import { useEffect } from 'react';
import { CheckCircle2, XCircle, Circle } from 'lucide-react';
import type { ExamQuestion, AnswerFeedback } from '@/lib/schemas/exam';
import { cn } from '@/lib/utils/cn';

interface QuestionCardProps {
  question: ExamQuestion;
  /** Opción seleccionada actualmente (id). */
  selectedId: string | null;
  /** Feedback en modo tutor (null en simulacro o antes de confirmar). */
  feedback: AnswerFeedback | null;
  /** ¿La respuesta está confirmada/bloqueada? */
  locked: boolean;
  onSelect: (optionId: string) => void;
}

/**
 * Pregunta MCQ. Teclas 1-5 seleccionan opción.
 * En modo tutor muestra feedback inmediato con explicación.
 */
export function QuestionCard({
  question,
  selectedId,
  feedback,
  locked,
  onSelect,
}: QuestionCardProps) {
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (locked) return;
      const digit = Number.parseInt(event.key, 10);
      if (Number.isNaN(digit)) return;
      const option = question.options[digit - 1];
      if (option) {
        event.preventDefault();
        onSelect(option.id);
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [question, locked, onSelect]);

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-card border border-border bg-surface p-6">
        {question.specialty ? (
          <span className="mb-3 inline-block rounded-full bg-surface-elevated px-3 py-1 text-xs font-medium text-text-muted">
            {question.specialty}
          </span>
        ) : null}
        <p className="text-lg font-medium text-text">{question.stem}</p>
      </div>

      <ul role="radiogroup" aria-label="Opciones de respuesta" className="flex flex-col gap-3">
        {question.options.map((option, i) => {
          const selected = selectedId === option.id;
          const isCorrect = feedback && feedback.correct_option_id === option.id;
          const isWrongSelected = feedback && selected && !feedback.correct;

          return (
            <li key={option.id}>
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={locked}
                onClick={() => onSelect(option.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-button border p-4 text-left transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-accent',
                  !feedback && selected && 'border-primary bg-primary/10',
                  !feedback && !selected && 'border-border bg-surface hover:bg-surface-elevated',
                  isCorrect && 'border-success bg-success/10',
                  isWrongSelected && 'border-danger bg-danger/10',
                  feedback && !isCorrect && !isWrongSelected && 'border-border bg-surface opacity-70',
                )}
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border text-sm font-semibold text-text-muted">
                  {i + 1}
                </span>
                <span className="flex-1 text-text">{option.text}</span>
                {isCorrect ? (
                  <CheckCircle2 className="size-5 text-success" aria-label="Correcta" />
                ) : isWrongSelected ? (
                  <XCircle className="size-5 text-danger" aria-label="Incorrecta" />
                ) : selected && !feedback ? (
                  <Circle className="size-5 fill-primary text-primary" aria-hidden />
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>

      {feedback ? (
        <div
          role="status"
          className={cn(
            'rounded-card border p-4',
            feedback.correct ? 'border-success bg-success/10' : 'border-danger bg-danger/10',
          )}
        >
          <p className={cn('font-semibold', feedback.correct ? 'text-success' : 'text-danger')}>
            {feedback.correct ? '¡Correcto!' : 'Incorrecto'}
          </p>
          {feedback.explanation ? (
            <p className="mt-2 text-sm text-text">{feedback.explanation}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
