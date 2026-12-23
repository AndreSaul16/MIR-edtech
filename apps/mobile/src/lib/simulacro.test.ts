import { describe, expect, it } from 'vitest';
import type { Intento, Pregunta } from '../types';
import { sampleContent } from '../content';
import { decodeExamAction, deriveExam, encodeExamAction, EXAM_DURATION_MS, isCompleteExam, sinSimulacroAbierto, type ExamAction } from './simulacro';
import { scoreSimulacro } from './scoring';
import { replayReview } from './review';
const start = Date.parse('2026-11-07T10:00:00Z');
const event = (id: string, minutes: number, extra: Partial<Intento> = {}): Intento => ({ id, fecha: new Date(start + minutes * 60_000).toISOString(), preguntaId: '2026-001', elegida: 2, seguridad: 'dudo', modo: 'simulacro', ms: 60_000, simulacroId: 'session', ...extra });
const action = (id: string, minutes: number, value: ExamAction) => event(id, minutes, { preguntaId: encodeExamAction(value), ms: 0, elegida: null });
const began = action('start', 0, { type: 'simulacro_iniciado', year: 2026 });
const now = (minutes: number) => start + minutes * 60_000;
export const examQuestions: Pregunta[] = Array.from({ length: 210 }, (_, i) => ({ ...sampleContent.questions[0], id: `2026-${String(i + 1).padStart(3, '0')}`, num: i + 1, reserva: i >= 200 }));

describe('immutable exam progress', () => {
  it('requires an official start marker and a complete ordered set of 210 unique questions', () => {
    expect(deriveExam([event('a', 1)], 'session', now(10))).toBeUndefined();
    expect(isCompleteExam(examQuestions, 2026)).toBe(true);
    expect(isCompleteExam(examQuestions.slice(1), 2026)).toBe(false);
    expect(isCompleteExam([...examQuestions.slice(1), examQuestions[1]], 2026)).toBe(false);
    expect(isCompleteExam(examQuestions, 2025)).toBe(false);
    expect(decodeExamAction('__mir_simulacro_v1__:bad')).toBeUndefined();
  });
  it('rebuilds answers, position, marks and blocks in deterministic order on a second phone', () => {
    const events = [began, event('a', 1), action('pos', 2, { type: 'position', index: 55 }), action('mark', 3, { type: 'mark', questionId: '2026-056', marked: true }), event('b', 4, { preguntaId: '2026-056', ms: 120_000 }), event('other', 5, { simulacroId: 'other' })];
    const state = deriveExam(events, 'session', now(5))!;
    expect(state).toMatchObject({ index: 55, elapsed: 5 * 60_000, remaining: EXAM_DURATION_MS - 5 * 60_000, blocks: [60_000, 120_000, 0, 0, 0] });
    expect([...state.marked]).toEqual(['2026-056']);
    expect(Object.keys(state.answers)).toEqual(['2026-001', '2026-056']);
    expect(deriveExam([...events].reverse().concat(events), 'session', now(5))).toEqual(state);
  });
  it('subtracts pauses across closed browsers and ignores duplicate pauses/resumes', () => {
    const events = [began, action('pause', 10, { type: 'pause' }), action('pause2', 15, { type: 'pause' }), action('resume', 40, { type: 'resume' }), action('resume2', 45, { type: 'resume' })];
    expect(deriveExam(events.slice(0, 3), 'session', now(100))).toMatchObject({ paused: true, elapsed: 10 * 60_000 });
    expect(deriveExam(events, 'session', now(50))).toMatchObject({ paused: false, elapsed: 20 * 60_000, finished: false });
  });
  it('finishes on timeout, excludes late answers and keeps the last valid answer', () => {
    const events = [began, event('a', 1), event('b', 2, { elegida: 1 }), event('late', 271, { elegida: 4 })];
    const state = deriveExam(events, 'session', now(300))!;
    expect(state).toMatchObject({ finished: true, remaining: 0, elapsed: EXAM_DURATION_MS });
    expect(state.answers['2026-001'].elegida).toBe(1);
    expect(scoreSimulacro(examQuestions, Object.fromEntries(Object.entries(state.answers).map(([id, a]) => [id, a.elegida])))).toMatchObject({ correct: 1, blank: 199, points: 3, scored: 200 });
  });
  it('freezes explicit results and puts wrong/doubtful exam answers in review', () => {
    const events = [began, event('answer', 1), action('finish', 2, { type: 'finish' }), event('after', 3, { elegida: 1 })];
    const state = deriveExam(events, 'session', now(100))!;
    expect(state).toMatchObject({ finished: true, elapsed: 2 * 60_000, paused: false });
    expect(state.answers['2026-001'].id).toBe('answer');
    expect(replayReview(examQuestions, events.slice(0, 3))).toHaveLength(1);
  });
  it('keeps answers saved in the same millisecond as finish, regardless of UUID order', () => {
    const events = [began, event('z-answer', 1), action('a-finish', 1, { type: 'finish' })];
    expect(deriveExam(events, 'session', now(5))!.answers['2026-001'].id).toBe('z-answer');
  });
});

it('las respuestas de un simulacro no cuentan fuera hasta que se termina', () => {
  const practica = event('p', 0, { simulacroId: undefined, modo: 'practica' });
  const abierto = [practica, began, event('a', 1)];
  expect(sinSimulacroAbierto(abierto, now(5)).map((a) => a.id)).toEqual(['p']);
  expect(sinSimulacroAbierto([...abierto, action('pausa', 6, { type: 'pause' })], now(900)).map((a) => a.id)).toEqual(['p']);
  expect(sinSimulacroAbierto([...abierto, action('fin', 6, { type: 'finish' })], now(7))).toHaveLength(4);
  expect(sinSimulacroAbierto(abierto, now(271))).toHaveLength(3);
});
