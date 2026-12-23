import { describe, expect, it } from 'vitest';
import { expectedValue, scoreSimulacro, shouldAnswer } from './scoring';
import type { Answer, Pregunta } from '../types';

function question(num: number, correcta: Answer | null = 1): Pregunta {
  return {
    id: `2026-${String(num).padStart(3, '0')}`, anio: 2026, num,
    enunciado: 'Caso de prueba', opciones: ['A', 'B', 'C', 'D'], correcta,
    reserva: num >= 201, asignatura: 'Prueba', tema: 'Prueba',
  };
}

describe('scoreSimulacro', () => {
  it('scores +3 correct, −1 wrong, 0 explicit blank and missing answer', () => {
    const result = scoreSimulacro([1, 2, 3, 4].map((n) => question(n)), {
      '2026-001': 1, '2026-002': 2, '2026-003': null,
    });
    expect(result).toMatchObject({ correct: 1, wrong: 1, blank: 2, scored: 4, points: 2, annulled: 0 });
    expect(result.net).toBeCloseTo(2 / 3);
  });

  it('takes each answer key from correcta, not a fixed option', () => {
    const questions = [1, 2, 3, 4].map((n) => question(n, n as Answer));
    const answers = Object.fromEntries(questions.map((q) => [q.id, q.correcta]));
    expect(scoreSimulacro(questions, answers).points).toBe(12);
  });

  it('replaces annulled mains in numeric order using valid reserves in numeric order', () => {
    const questions = [question(202, 3), question(3, null), question(201, 2), question(2, 4), question(1, null)];
    const result = scoreSimulacro(questions, { '2026-001': 1, '2026-002': 4, '2026-003': 1, '2026-201': 2, '2026-202': 3 });
    expect(result.replacements).toEqual([
      { annulledId: '2026-001', reserveId: '2026-201' },
      { annulledId: '2026-003', reserveId: '2026-202' },
    ]);
    expect(result.questionIds).toEqual(['2026-201', '2026-002', '2026-202']);
    expect(result).toMatchObject({ correct: 3, points: 9, scored: 3, annulled: 2 });
  });

  it('skips annulled reserves without consuming a replacement slot', () => {
    const result = scoreSimulacro([question(1, null), question(2, null), question(201, null), question(202, 2), question(203, null), question(204, 4)], {
      '2026-201': 1, '2026-202': 2, '2026-203': 3, '2026-204': 4,
    });
    expect(result.questionIds).toEqual(['2026-202', '2026-204']);
    expect(result.points).toBe(6);
  });

  it('scores a blank replacement as blank, never using the annulled main answer', () => {
    const result = scoreSimulacro([question(1, null), question(201, 2)], { '2026-001': 2 });
    expect(result).toMatchObject({ correct: 0, wrong: 0, blank: 1, points: 0, scored: 1 });
  });

  it('scores wrong answers on reserves normally', () => {
    expect(scoreSimulacro([question(1, null), question(201, 2)], { '2026-201': 3 }).points).toBe(-1);
  });

  it('does not score unused reserves or use them to fill missing ordinary questions', () => {
    const result = scoreSimulacro([question(1), question(201), question(202)], { '2026-001': 1, '2026-201': 1, '2026-202': 1 });
    expect(result).toMatchObject({ points: 3, scored: 1, replacements: [] });
  });

  it('leaves annulled mains unscored when valid reserves run out', () => {
    const result = scoreSimulacro([question(1, null), question(2, null), question(201)], { '2026-201': 1 });
    expect(result).toMatchObject({ scored: 1, annulled: 2, points: 3 });
  });

  it('handles no questions, all annulled questions, and reserves alone', () => {
    for (const questions of [[], [question(1, null), question(201, null)], [question(201)]]) {
      expect(scoreSimulacro(questions, {})).toMatchObject({ scored: 0, points: 0, net: 0 });
    }
  });

  it('scores at most 200 of 210 questions, using at most 10 valid reserves', () => {
    const questions = Array.from({ length: 210 }, (_, i) => question(i + 1, i < 15 ? null : 1));
    const answers = Object.fromEntries(questions.map((q) => [q.id, 1 as const]));
    const result = scoreSimulacro(questions, answers);
    expect(result).toMatchObject({ scored: 195, points: 585, annulled: 15 });
    expect(result.replacements).toHaveLength(10);
    const allValid = questions.map((q) => ({ ...q, correcta: 1 as const }));
    expect(scoreSimulacro(allValid, answers)).toMatchObject({ scored: 200, points: 600 });
  });

  it('never counts a repeated ID twice or accepts out-of-range reserve numbers', () => {
    const result = scoreSimulacro([question(1), question(1), question(2, null), question(211), question(0)], { '2026-001': 1, '2026-211': 1 });
    expect(result).toMatchObject({ scored: 1, points: 3, annulled: 1 });
  });

  it('does not mutate the input arrays, questions or answer map', () => {
    const questions = Object.freeze([Object.freeze(question(201)), Object.freeze(question(1, null))]);
    const answers = Object.freeze({ '2026-201': 1 as const });
    expect(scoreSimulacro(questions, answers).points).toBe(3);
    expect(questions[0].num).toBe(201);
  });
});

describe('expected value of answering', () => {
  it.each([[0, -1], [.25, 0], [.5, 1], [1, 3]])('p=%s yields %s points', (probability, points) => {
    expect(expectedValue(probability)).toBe(points);
  });
  it('only recommends answering strictly above 25%', () => {
    expect(shouldAnswer(.249)).toBe(false);
    expect(shouldAnswer(.25)).toBe(false);
    expect(shouldAnswer(.251)).toBe(true);
  });
  it.each([-1, 1.1, NaN, Infinity, -Infinity])('rejects invalid probability %s', (probability) => {
    expect(() => expectedValue(probability)).toThrow(RangeError);
    expect(() => shouldAnswer(probability)).toThrow(RangeError);
  });
});
