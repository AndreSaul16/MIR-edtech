import { describe, expect, it } from 'vitest';
import { createEmptyCard, Rating } from 'ts-fsrs';
import { sampleContent } from '../content';
import type { Intento } from '../types';
import { orderedAttempts, planificador, practiceQuestions, preguntasUtiles, ratingFor, replayReview, resumeQuestion, siguienteEn, todayQueue } from './review';

const q = sampleContent.questions[0];
const attempt = (id: string, date: string, extra: Partial<Intento> = {}): Intento => ({ id, preguntaId: q.id, fecha: date, elegida: q.correcta, seguridad: 'segura', ms: 100, modo: 'practica', ...extra });

describe('FSRS replay', () => {
  it('excludes pending images from practice and review even after a simulacro failure', () => {
    const pending = { ...q, id: '2025-001', anio: 2025, imagen: undefined, imagen_pendiente: true };
    const events = [attempt('missing-image', '2026-11-07T10:00:00Z', { preguntaId: pending.id, elegida: null, modo: 'simulacro' })];
    expect(practiceQuestions([pending, q])).toEqual([q]);
    expect(replayReview([pending, q], events)).toEqual([]);
    expect(resumeQuestion(practiceQuestions([pending, q]), events, pending.id)).toBe(q.id);
  });
  it.each([
    [null, 'segura', Rating.Again], [2, 'segura', Rating.Again],
    [1, 'azar', Rating.Hard], [1, 'dudo', Rating.Good], [1, 'segura', Rating.Easy],
  ] as const)('maps answer %s and confidence %s', (answer, confidence, rating) => {
    expect(ratingFor(attempt('a', '2026-11-07T10:00:00Z', { elegida: answer, seguridad: confidence }), q)).toBe(rating);
  });
  it('enrolls failed/blank/doubtful questions, ignores missing and annulled keys', () => {
    const questions = [q, { ...q, id: 'blank' }, { ...q, id: 'doubt' }, { ...q, id: 'luck' }, { ...q, id: 'easy' }, { ...q, id: 'annulled', correcta: null }];
    const events = questions.map((question, i) => attempt(String(i), '2026-11-07T10:00:00Z', {
      preguntaId: question.id, elegida: i === 0 ? 2 : i === 1 ? null : 1, seguridad: i === 2 ? 'dudo' : i === 3 ? 'azar' : 'segura',
    }));
    expect(replayReview(questions, events).map((e) => e.question.id).sort()).toEqual(['blank', 'doubt', 'luck', q.id].sort());
    expect(replayReview([q], [attempt('missing', '2026-11-07T10:00:00Z', { preguntaId: 'missing' })])).toEqual([]);
  });
  it('replays ALL answers chronologically, deduplicating IDs and resolving ties deterministically', () => {
    const events = [attempt('c', '2026-11-10T10:00:00Z'), attempt('b', '2026-11-08T10:00:00Z', { elegida: 2, seguridad: 'dudo', modo: 'simulacro', simulacroId: 'exam' }), attempt('a', '2026-11-07T10:00:00Z')];
    const original = JSON.stringify(events);
    const scheduler = planificador();
    let expected = createEmptyCard(new Date(events[2].fecha));
    for (const event of orderedAttempts(events)) expected = scheduler.next(expected, new Date(event.fecha), ratingFor(event, q)).card;
    expect(replayReview([q], events)[0].card).toEqual(expected);
    expect(replayReview([q], [...events].reverse().concat(events))).toEqual(replayReview([q], events));
    expect(JSON.stringify(events)).toBe(original);
    expect(orderedAttempts([attempt('b', events[0].fecha), attempt('a', events[0].fecha)]).map((a) => a.id)).toEqual(['a', 'b']);
  });
  it('no amontona el repaso la víspera del examen ni lo deja vencido después', () => {
    const muchas = Array.from({ length: 30 }, (_, i) => ({ ...q, id: `q${i}` }));
    const events = muchas.flatMap((question, i) => [0, 1, 6, 20].map((dia, k) => attempt(`${i}-${k}`, new Date(Date.UTC(2026, 11, 1 + i % 20 + dia, 10)).toISOString(), { preguntaId: question.id, elegida: k ? 1 : 2, seguridad: 'dudo' })));
    const entries = replayReview(muchas, events);
    const porDia = new Map<string, number>(); for (const e of entries) { const d = e.card.due.toISOString().slice(0, 10); porDia.set(d, (porDia.get(d) ?? 0) + 1); }
    expect(entries).toHaveLength(30); expect(Math.max(...porDia.values())).toBeLessThanOrEqual(3);
    expect(entries.some((e) => e.card.due > new Date('2027-01-23T00:00:00Z'))).toBe(true);
  });
  it('lo fallado vuelve mañana, no dentro de unos minutos', () => {
    const [entry] = replayReview([q], [attempt('a', '2026-12-01T10:00:00Z', { elegida: 2 })]);
    expect(entry.card.due.getTime() - Date.parse('2026-12-01T10:00:00Z')).toBeGreaterThanOrEqual(86_400_000);
  });
  it('un fallo dado por seguro sale el primero y, ya acertado, vuelve antes de una semana', () => {
    const otra = { ...q, id: 'otra' };
    const fallos = [attempt('a', '2026-12-01T09:00:00Z', { preguntaId: otra.id, elegida: 2, seguridad: 'azar' }), attempt('b', '2026-12-01T10:00:00Z', { elegida: 2 })];
    expect(todayQueue(replayReview([q, otra], fallos), new Date('2026-12-03T12:00:00Z')).map((e) => e.question.id)).toEqual([q.id, otra.id]);
    const acertada = replayReview([q], [fallos[1], attempt('c', '2026-12-02T10:00:00Z')])[0];
    expect(acertada.card.due.getTime() - Date.parse('2026-12-02T10:00:00Z')).toBeLessThanOrEqual(7 * 86_400_000);
  });
  it('deja fuera de la práctica las anuladas y las que no tienen imagen', () => {
    expect(preguntasUtiles([q, { ...q, id: 'anulada', correcta: null }, { ...q, id: 'sin', imagen_pendiente: true }])).toEqual([q]);
  });
  it('filters due today using local end of day and sorts by due date', () => {
    const entry = replayReview([q], [attempt('a', '2026-11-07T10:00:00Z', { elegida: null })])[0];
    expect(todayQueue([entry], new Date('2026-11-07T12:00:00'))).toHaveLength(0);
    expect(todayQueue([entry], new Date('2026-11-08T00:30:00'))).toHaveLength(1);
  });
  it('«Seguir» lleva a la abierta sin contestar o a la siguiente nueva, nunca a la recién contestada', () => {
    const [a, b, c] = sampleContent.questions;
    const events = [attempt('1', '2026-11-07T12:00:00Z', { preguntaId: a.id })];
    expect(resumeQuestion([a, b, c], events)).toBe(b.id);
    expect(resumeQuestion([a, b, c], events, { id: a.id, at: '2026-11-07T12:00:00Z' })).toBe(b.id);
    expect(resumeQuestion([a, b, c], events, { id: c.id, at: '2026-11-07T13:00:00Z' })).toBe(c.id);
    expect(resumeQuestion([a, b, c], events, { id: 'unknown', at: '2026-11-08T13:00:00Z' })).toBe(b.id);
  });
  it('la serie salta lo contestado, da la vuelta y no repite la actual mientras haya otra', () => {
    const serie = sampleContent.questions.slice(0, 3); const [a, b, c] = serie;
    const hechas = (...ids: string[]) => ids.map((id) => attempt(id, '2026-11-07T12:00:00Z', { preguntaId: id }));
    expect(siguienteEn(serie, hechas(a.id, b.id), a.id)?.id).toBe(c.id);
    expect(siguienteEn(serie, hechas(b.id, c.id), c.id)?.id).toBe(a.id);
    expect(siguienteEn(serie, hechas(a.id, b.id, c.id), b.id)?.id).toBe(c.id);
    expect(siguienteEn([a], hechas(a.id), a.id)?.id).toBe(a.id);
    expect(siguienteEn([], [])).toBeUndefined();
  });
});
