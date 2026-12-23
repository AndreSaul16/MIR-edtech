import { createEmptyCard, fsrs, Rating, type Card } from 'ts-fsrs';
import type { Intento, Pregunta } from '../types';

/** Sin pasos de minutos: lo fallado vuelve mañana, no dentro de un rato. */
export const planificador = () => fsrs({ enable_fuzz: false, enable_short_term: false });
/** Un fallo dado por seguro reaparece antes que los demás: tras acertarlo vuelve, como tarde, a la semana. */
const VUELTA_SEGURA_MS = 7 * 86_400_000;

export const orderedAttempts = <T extends Intento>(attempts: readonly T[]): T[] =>
  [...new Map(attempts.map((a) => [a.id, a])).values()].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha) || a.id.localeCompare(b.id));

export function ratingFor(attempt: Intento, question: Pregunta): Rating.Again | Rating.Hard | Rating.Good | Rating.Easy {
  if (attempt.elegida === null || attempt.elegida !== question.correcta) return Rating.Again;
  return attempt.seguridad === 'azar' ? Rating.Hard : attempt.seguridad === 'dudo' ? Rating.Good : Rating.Easy;
}

/** `confiado`: el último fallo se marcó como seguro. `porOtra`: lo último fue un repaso con otra pregunta, así que ahora toca ella misma. */
export type ReviewEntry = { question: Pregunta; card: Card; lastAttempt: Intento; confiado: boolean; porOtra: boolean };

export const practiceQuestions = (questions: readonly Pregunta[]): Pregunta[] => questions.filter((q) => !q.imagen_pendiente);
/** Con respuesta válida: las anuladas se pueden consultar, pero no se practican. */
export const preguntasUtiles = (questions: readonly Pregunta[]): Pregunta[] => practiceQuestions(questions).filter((q) => q.correcta !== null);

/** Los dos cuadernos completos más recientes se guardan para simulacros, mientras no se hayan usado. */
export function aniosReservados(questions: readonly Pregunta[], attempts: readonly Intento[]): Set<number> {
  const anios = [...new Set(questions.map((q) => q.anio))];
  if (anios.length < 4) return new Set();
  const completos = anios.filter((a) => !questions.some((q) => q.anio === a && q.imagen_pendiente)).sort((a, b) => b - a).slice(0, 2);
  const usados = new Set(attempts.filter((a) => a.modo === 'simulacro').map((a) => Number(a.preguntaId.split('-')[0])));
  return new Set(completos.filter((a) => !usados.has(a)));
}

/** Rebuild from the complete immutable log. No wall clock or randomness inside replay. */
export function replayReview(questions: readonly Pregunta[], attempts: readonly Intento[]): ReviewEntry[] {
  const scheduler = planificador();
  const keys = new Map(preguntasUtiles(questions).map((q) => [q.id, q]));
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
    const confiado = rating === Rating.Again ? attempt.elegida !== null && attempt.seguridad === 'segura' : false;
    // Lo que vence después del examen no se adelanta: FSRS ya espera que se recuerde ese día.
    if (rating !== Rating.Again && previous?.confiado) card.due = new Date(Math.min(card.due.getTime(), now.getTime() + VUELTA_SEGURA_MS));
    cards.set(question.id, { question, card, lastAttempt: attempt, confiado, porOtra: !!attempt.repasaA });
    // La que tocaba repasar avanza con esta respuesta, pero nunca como «fácil»: no es ella la que se ha contestado.
    const suya = attempt.repasaA && attempt.repasaA !== question.id ? cards.get(attempt.repasaA) : undefined;
    if (suya) cards.set(suya.question.id, { ...suya, card: scheduler.next(suya.card, now, rating === Rating.Easy ? Rating.Good : rating).card, porOtra: true });
  }
  return [...cards.values()].filter((entry) => enrolled.has(entry.question.id)).sort((a, b) => a.card.due.getTime() - b.card.due.getTime() || a.question.id.localeCompare(b.question.id));
}

/** Vence hoy: incluye lo que queda de día. Primero lo que se falló estando seguro. */
export function todayQueue(entries: readonly ReviewEntry[], now = new Date()): ReviewEntry[] {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return entries.filter((e) => e.card.due <= end).sort((a, b) => Number(b.confiado) - Number(a.confiado));
}

/** La siguiente de la serie que aún no se ha contestado; si no queda ninguna, la siguiente en orden. */
export function siguienteEn(serie: readonly Pregunta[], attempts: readonly Intento[], tras?: string): Pregunta | undefined {
  const vistas = new Set(attempts.map((a) => a.preguntaId));
  const desde = serie.findIndex((q) => q.id === tras) + 1;
  const orden = [...serie.slice(desde), ...serie.slice(0, desde)].filter((q) => q.id !== tras);
  return orden.find((q) => !vistas.has(q.id)) ?? orden[0] ?? serie[0];
}

export type ResumePoint = { id: string; at: string };
/** La pregunta que se dejó abierta sin contestar o, si no hay, la siguiente nueva. */
export function resumeQuestion(questions: readonly Pregunta[], attempts: readonly Intento[], local?: string | ResumePoint): string {
  const punto = typeof local === 'string' ? { id: local, at: '' } : local;
  if (punto && questions.some((q) => q.id === punto.id)
    && !attempts.some((a) => a.preguntaId === punto.id && (!punto.at || Date.parse(a.fecha) >= Date.parse(punto.at)))) return punto.id;
  const ultima = orderedAttempts(attempts).filter((a) => questions.some((q) => q.id === a.preguntaId)).at(-1);
  return siguienteEn(questions, attempts, ultima?.preguntaId)?.id ?? '';
}
