import { expect, it } from 'vitest';
import type { Pregunta } from '../types';
import { buscarPreguntas } from './buscar';

const qs = [
  { id: '2025-001', anio: 2025, asignatura: 'Cardiología', tema: 'Valvulopatías', enunciado: 'Mujer con estenosis mitral', opciones: ['Reumática', 'Séptica'] },
  { id: '2024-002', anio: 2024, asignatura: 'Nefrología', tema: 'Glomérulo', enunciado: 'Varón con hematuria', opciones: ['IgA'] },
] as unknown as Pregunta[];
const ids = (...a: Parameters<typeof buscarPreguntas>) => buscarPreguntas(...a).map((q) => q.id);

it('ignora tildes, mayúsculas y orden, y exige todas las palabras', () => {
  expect(ids(qs, 'MITRAL reumatica')).toEqual(['2025-001']);
  expect(ids(qs, 'mitral hematuria')).toEqual([]);
  expect(ids(qs, '  ')).toHaveLength(2);
});
it('combina texto, año y asignatura', () => {
  expect(ids(qs, 'con', { anio: 2024 })).toEqual(['2024-002']);
  expect(ids(qs, '', { asignatura: 'Cardiología' })).toEqual(['2025-001']);
  expect(ids(qs, 'mitral', { anio: 2024 })).toEqual([]);
});
