import { createEmptyCard, fsrs, Rating, type Card } from 'ts-fsrs';
import type { Intento, Pregunta } from '../types';

// End of the last study day in Spain; override in tests or for another exam.
export const REVIEW_DEADLINE = new Date('2027-01-22T23:59:59.999+01:00');
export const orderedAttempts = <T extends Intento>(attempts: readonly T[]): T[] =>
  [...new Map(attempts.map((a) => [a.id, a])).values()].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha) || a.id.localeCompare(b.id));

export function ratingFor(attempt: Intento, question: Pregunta): Rating.Again | Rating.Hard | Rating.Good | Rating.Easy {
  if (attempt.elegida === null || attempt.elegida !== question.correcta) return Rating.Again;
  return attempt.seguridad === 'azar' ? Rating.Hard : attempt.seguridad === 'dudo' ? Rating.Good : Rating.Easy;
}

export type ReviewEntry = { question: Pregunta; card: Card; lastAttempt: Intento };

export const practiceQuestions = (questions: readonly Pregunta[]): Pregunta[] => questions.filter((q) => !q.imagen_pendiente);

/** Rebuild from the complete immutable log. No wall clock or randomness inside replay. */
export function replayReview(questions: readonly Pregunta[], attempts: readonly Intento[], deadline = REVIEW_DEADLINE): ReviewEntry[] {
  const scheduler = fsrs({ enable_fuzz: false });
  const keys = new Map(practiceQuestions(questions).filter((q) => q.correcta !== null).map((q) => [q.id, q]));
  const cards = new Map<string, ReviewEntry>();
  const enrolled = new Set<string>();
  for (const attempt of orderedAttempts(attempts)) {
    const question = keys.get(attempt.preguntaId);
    if (!question || !Number.isFinite(Date.parse(attempt.fecha))) continue;
    const previous = cards.get(question.id);
    const rating = ratingFor(attempt, question);
    // Replay even confidently correct answers; enrollment is a separate policy.
    if (rating !== Rating.Easy) enrolled.add(question.id);
    const now = new Date(attempt.fecha);
    const card = scheduler.next(previous?.card ?? createEmptyCard(now), now, rating).card;
    card.due = new Date(Math.min(card.due.getTime(), deadline.getTime()));
    cards.set(question.id, { question, card, lastAttempt: attempt });
  }
  return [...cards.values()].filter((entry) => enrolled.has(entry.question.id)).sort((a, b) => a.card.due.getTime() - b.card.due.getTime() || a.question.id.localeCompare(b.question.id));
}

/** Due today includes the rest of the local calendar day. */
export function todayQueue(entries: readonly ReviewEntry[], now = new Date()): ReviewEntry[] {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return entries.filter((e) => e.card.due <= end);
}

export type ResumePoint = { id: string; at: string };
export function resumeQuestion(questions: readonly Pregunta[], attempts: readonly Intento[], local?: string | ResumePoint): string {
  const latest = orderedAttempts(attempts).filter((a) => questions.some((q) => q.id === a.preguntaId)).at(-1);
  const localId = typeof local === 'string' ? local : local?.id;
  const validLocal = questions.some((q) => q.id === localId);
  if (validLocal && (!latest || (typeof local !== 'string' && local && Date.parse(local.at) >= Date.parse(latest.fecha)))) return localId!;
  return latest?.preguntaId ?? questions[0]?.id ?? '';
}
