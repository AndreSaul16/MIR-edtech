import { describe, expect, it } from 'vitest';
import { sampleContent } from '../content';
import type { Intento } from '../types';
import { accuracyRows, subjectPriorities } from './statistics';
const q = sampleContent.questions[0];
const event = (i: number, extra: Partial<Intento> = {}): Intento => ({ id: String(i), preguntaId: q.id, fecha: '2026-11-07T12:00:00Z', elegida: 1, seguridad: 'azar', ms: 1, modo: 'practica', ...extra });

describe('dashboard', () => {
  it.each([[29, 20, undefined], [30, 8, 'te compensa contestar'], [32, 8, 'mejor en blanco'], [30, 7, 'mejor en blanco']] as const)('verdict for %s answers and %s correct', (n, right, verdict) => {
    const row = accuracyRows(Array.from({ length: n }, (_, i) => event(i, { elegida: i < right ? 1 : 2 })), [q])[2];
    expect(row).toMatchObject({ total: n, correct: right, accuracy: right / n, verdict });
  });
  it('excludes blanks, unknown IDs and annulled questions from accuracy', () => {
    const rows = accuracyRows([event(0), event(1, { elegida: null }), event(2, { preguntaId: 'anulada' }), event(3, { preguntaId: 'missing' })], [q, { ...q, id: 'anulada', correcta: null }]);
    expect(rows[2].total).toBe(1);
  });
  it('sorts exam weight × failure rate, counts blanks, excludes reserves', () => {
    const questions = [{ ...q, id: 'a', asignatura: 'A' }, { ...q, id: 'b', asignatura: 'A' }, { ...q, id: 'c', asignatura: 'B' }, { ...q, id: 'reserve', reserva: true, asignatura: 'C' }];
    const rows = subjectPriorities([event(1, { preguntaId: 'a', elegida: null }), event(2, { preguntaId: 'b' }), event(3, { preguntaId: 'c', elegida: 2 })], questions);
    expect(rows.map((r) => r.subject)).toEqual(['A', 'B']);
    expect(rows[0]).toMatchObject({ weight: 2 / 3, failureRate: .5, priority: 1 / 3, count: 2 });
    expect(subjectPriorities([], questions).every((r) => r.priority === 0)).toBe(true);
  });
});
