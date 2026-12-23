import type { Intento, Pregunta } from '../types';
import { orderedAttempts } from './review';

export const EXAM_DURATION_MS = 270 * 60_000;
const PREFIX = '__mir_simulacro_v1__:';
export type ExamAction = { type: 'simulacro_iniciado'; year: number }
  | { type: 'position'; index: number } | { type: 'mark'; questionId: string; marked: boolean }
  | { type: 'pause' | 'resume' | 'finish' };
export const encodeExamAction = (action: ExamAction) => PREFIX + JSON.stringify(action);
export function decodeExamAction(id: string): ExamAction | undefined {
  if (!id.startsWith(PREFIX)) return;
  try {
    const value = JSON.parse(id.slice(PREFIX.length));
    if (value.type === 'simulacro_iniciado' && Number.isInteger(value.year)) return value;
    if (value.type === 'position' && Number.isInteger(value.index) && value.index >= 0 && value.index < 210) return value;
    if (value.type === 'mark' && typeof value.questionId === 'string' && typeof value.marked === 'boolean') return value;
    if (['pause', 'resume', 'finish'].includes(value.type)) return value;
  } catch { /* Unknown protocol records are ignored. */ }
}
export const isExamMarker = (attempt: Intento) => attempt.preguntaId.startsWith(PREFIX);

export function isCompleteExam(questions: readonly Pregunta[], year: number) {
  return questions.length === 210 && new Set(questions.map((q) => q.id)).size === 210
    && new Set(questions.map((q) => q.num)).size === 210
    && questions.every((q) => q.anio === year && q.num >= 1 && q.num <= 210 && q.reserva === (q.num > 200));
}

/** Pause time is excluded, all other time (including a closed browser) counts. */
export function deriveExam(attempts: readonly Intento[], id: string, now: number) {
  const rank = (event: Intento) => {
    const action = decodeExamAction(event.preguntaId);
    return action?.type === 'simulacro_iniciado' ? 0 : action?.type === 'finish' ? 5 : action?.type === 'resume' ? 4 : action?.type === 'pause' ? 3 : action ? 2 : 1;
  };
  const events = orderedAttempts(attempts.filter((a) => a.simulacroId === id && a.modo === 'simulacro'))
    .sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha) || rank(a) - rank(b) || a.id.localeCompare(b.id));
  const start = events.find((e) => decodeExamAction(e.preguntaId)?.type === 'simulacro_iniciado');
  if (!start) return;
  const action = decodeExamAction(start.preguntaId);
  if (action?.type !== 'simulacro_iniciado') return;
  let runningSince: number | undefined = Date.parse(start.fecha);
  let elapsed = 0;
  let finished = false;
  let index = 0;
  const marked = new Set<string>();
  const answers: Record<string, Intento> = {};
  const blocks = [0, 0, 0, 0, 0];
  for (const event of events.filter((e) => Date.parse(e.fecha) >= Date.parse(start.fecha))) {
    const timestamp = Math.max(Date.parse(start.fecha), Date.parse(event.fecha));
    const activeElapsed = elapsed + (runningSince === undefined ? 0 : Math.max(0, timestamp - runningSince));
    if (finished || activeElapsed > EXAM_DURATION_MS) break;
    const command = decodeExamAction(event.preguntaId);
    if (command?.type === 'pause' || command?.type === 'finish') {
      elapsed = activeElapsed;
      runningSince = undefined;
      if (command.type === 'finish') finished = true;
    } else if (command?.type === 'resume' && runningSince === undefined) runningSince = timestamp;
    else if (command?.type === 'position') index = command.index;
    else if (command?.type === 'mark') {
      if (command.marked) marked.add(command.questionId); else marked.delete(command.questionId);
    } else if (!isExamMarker(event) && runningSince !== undefined) {
      answers[event.preguntaId] = event;
      const number = Number(event.preguntaId.split('-').at(-1));
      if (number >= 1 && number <= 210) blocks[Math.floor((number - 1) / 50)] += event.ms;
    }
  }
  elapsed = Math.min(EXAM_DURATION_MS, elapsed + (runningSince === undefined ? 0 : Math.max(0, now - runningSince)));
  return { id, year: action.year, startedAt: start.fecha, index, marked, answers, blocks, elapsed,
    remaining: Math.max(0, EXAM_DURATION_MS - elapsed), paused: runningSince === undefined && !finished,
    finished: finished || elapsed >= EXAM_DURATION_MS };
}
export type ExamState = NonNullable<ReturnType<typeof deriveExam>>;

/** Mientras un simulacro sigue abierto, sus respuestas no cuentan en ningún sitio: delatarían si vas acertando. */
export function sinSimulacroAbierto<T extends Intento>(attempts: readonly T[], now = Date.now()): T[] {
  const ids = new Set(attempts.flatMap((a) => a.simulacroId ? [a.simulacroId] : []));
  const abiertos = new Set([...ids].filter((id) => { const s = deriveExam(attempts, id, now); return s && !s.finished; }));
  return abiertos.size ? attempts.filter((a) => !a.simulacroId || !abiertos.has(a.simulacroId)) : [...attempts];
}
