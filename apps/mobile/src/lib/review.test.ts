import { describe, expect, it } from 'vitest';
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs';
import { sampleContent } from '../content';
import type { Intento } from '../types';
import { orderedAttempts, practiceQuestions, ratingFor, replayReview, resumeQuestion, REVIEW_DEADLINE, todayQueue } from './review';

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
    const events = [attempt('c', '2026-11-10T10:00:00Z'), attempt('b', '2026-11-08T10:00:00Z', { elegida: 2, modo: 'simulacro', simulacroId: 'exam' }), attempt('a', '2026-11-07T10:00:00Z')];
    const original = JSON.stringify(events);
    const scheduler = fsrs({ enable_fuzz: false });
    let expected = createEmptyCard(new Date(events[2].fecha));
    for (const event of orderedAttempts(events)) expected = scheduler.next(expected, new Date(event.fecha), ratingFor(event, q)).card;
    expect(replayReview([q], events)[0].card).toEqual(expected);
    expect(replayReview([q], [...events].reverse().concat(events))).toEqual(replayReview([q], events));
    expect(JSON.stringify(events)).toBe(original);
    expect(orderedAttempts([attempt('b', events[0].fecha), attempt('a', events[0].fecha)]).map((a) => a.id)).toEqual(['a', 'b']);
  });
  it('clamps every step to the configurable exam deadline', () => {
    const events = [attempt('a', '2027-01-22T22:59:59.999Z', { seguridad: 'dudo' }), attempt('b', '2027-01-23T12:00:00Z')];
    expect(replayReview([q], events)[0].card.due.getTime()).toBeLessThanOrEqual(REVIEW_DEADLINE.getTime());
    const deadline = new Date('2026-11-07T10:00:00Z');
    expect(replayReview([q], events, deadline)[0].card.due).toEqual(deadline);
  });
  it('filters due today using local end of day and sorts by due date', () => {
    const entry = replayReview([q], [attempt('a', '2026-11-07T10:00:00Z', { elegida: null })])[0];
    expect(todayQueue([entry], new Date('2026-11-06T12:00:00'))).toHaveLength(0);
    expect(todayQueue([entry], new Date('2026-11-07T12:00:00'))).toHaveLength(1);
  });
  it('resumes from a remote attempt unless the local question was visited later', () => {
    const second = sampleContent.questions[1];
    const events = [attempt('a', '2026-11-07T12:00:00Z')];
    expect(resumeQuestion([q, second], events)).toBe(q.id);
    expect(resumeQuestion([q, second], events, { id: second.id, at: '2026-11-07T11:00:00Z' })).toBe(q.id);
    expect(resumeQuestion([q, second], events, { id: second.id, at: '2026-11-07T13:00:00Z' })).toBe(second.id);
    expect(resumeQuestion([q, second], events, { id: 'unknown', at: '2026-11-08T13:00:00Z' })).toBe(q.id);
  });
});
