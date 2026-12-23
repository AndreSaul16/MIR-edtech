import { describe, expect, it } from 'vitest';
import type { AtlasEvent } from '../../db';
import type { Intento, Pregunta } from '../../types';
import { dominio, nivelDe, racha, resumen } from './logros';

const qs = Array.from({ length: 12 }, (_, i) => ({ id: `q${i}`, asignatura: i < 6 ? 'Cardiología' : 'Nefrología', correcta: i === 11 ? null : 1 })) as Pregunta[];
const intento = (preguntaId: string, elegida: number, fecha: string) => ({ id: `${preguntaId}${fecha}`, preguntaId, elegida, fecha, seguridad: 'dudo', ms: 1, modo: 'practica' }) as Intento;
const d = (n: number, h = 12) => new Date(2026, 11, n, h).toISOString();
const hoy = new Date(2026, 11, 22, 9);

describe('racha', () => {
  it('cuenta días seguidos y no se rompe si hoy aún no has estudiado', () => {
    expect(racha([d(19), d(20), d(21), d(21, 23)], hoy)).toEqual({ actual: 3, mejor: 3, hoy: false });
    expect(racha([d(22), d(21)], hoy)).toEqual({ actual: 2, mejor: 2, hoy: true });
  });
  it('se pierde tras un día en blanco, pero conserva la mejor marca', () => {
    expect(racha([d(17), d(18), d(19), d(20)], hoy)).toEqual({ actual: 0, mejor: 4, hoy: false });
    expect(racha([], hoy)).toEqual({ actual: 0, mejor: 0, hoy: false });
  });
});

describe('puntos y logros', () => {
  const evento = (tipo: 'leccion' | 'reto', organo: string, puntos?: number) => ({ id: Math.random().toString(), tipo, organo, puntos, total: tipo === 'reto' ? 10 : undefined, fecha: d(21) }) as AtlasEvent;
  it('repetir una lección o empeorar un reto no suma', () => {
    const una = resumen([], [evento('leccion', 'corazon'), evento('reto', 'corazon', 8)], qs, 6, hoy);
    const varias = resumen([], [evento('leccion', 'corazon'), evento('leccion', 'corazon'), evento('reto', 'corazon', 8), evento('reto', 'corazon', 3)], qs, 6, hoy);
    expect(una.xp).toBe(80); expect(varias.xp).toBe(80);
  });
  it('el nivel sube justo en su umbral', () => {
    expect([0, 282, 283, 519, 520].map(nivelDe)).toEqual([1, 1, 2, 2, 3]);
    const r = resumen([], [], qs, 6, hoy); expect(r).toMatchObject({ xp: 0, nivel: 1, avance: 0, faltan: 283 });
  });
  it('una cuenta se salda al acertar lo que fallaste, no al revés', () => {
    const saldada = (i: Intento[]) => resumen(i, [], qs, 6, hoy).logros.find((l) => l.id === 'saldada')!.progreso;
    expect(saldada([intento('q1', 2, d(20)), intento('q1', 1, d(21))])).toBe(1);
    expect(saldada([intento('q1', 1, d(20)), intento('q1', 2, d(21))])).toBe(0);
  });
  it('ignora las anuladas y las preguntas que ya no existen', () => {
    expect(resumen([intento('q11', 1, d(21)), intento('otra', 1, d(21))], [], qs, 6, hoy).xp).toBe(0);
  });
});

describe('mapa de conocimiento', () => {
  it('sube con aciertos, baja con fallos y pone primero lo flojo con datos suficientes', () => {
    const datos = [0, 1, 2, 3, 4].flatMap((i) => [intento(`q${i}`, 1, d(10 + i)), intento(`q${i + 6}`, 2, d(10 + i))]).filter((a) => a.preguntaId !== 'q11');
    const [a, b] = dominio(datos, qs);
    expect([a.asignatura, b.asignatura]).toEqual(['Nefrología', 'Cardiología']);
    expect(b.p).toBeGreaterThan(0.9); expect(a.p).toBeLessThan(0.3);
  });
  it('acertar cinco veces la misma pregunta no es dominar la asignatura', () => {
    const repetida = dominio([1, 2, 3, 4, 5].map((i) => intento('q1', 1, d(10 + i))), qs).find((x) => x.asignatura === 'Cardiología')!;
    expect(repetida.n).toBe(1); expect(repetida.p).toBeLessThan(0.5);
  });
});
