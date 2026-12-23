import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Intento, Pregunta } from '../types';
import { parecido, PARECIDO_MINIMO, pasoDeRepaso, sustituta } from './parecidas';
import { replayReview, todayQueue } from './review';
import { crearSesion, pendientes, rutaDe } from './sesion';

const q = (id: string, enunciado: string, extra: Partial<Pregunta> = {}): Pregunta => ({ id, anio: Number(id.slice(0, 4)), num: Number(id.slice(5)), enunciado, opciones: ['uno', 'dos', 'tres', 'cuatro'], correcta: 1, reserva: false, asignatura: 'Nefrología', tema: 'Tubulopatías', ...extra });
const bartter = q('2022-001', 'Hipopotasemia con alcalosis metabólica y tensión normal: síndrome de Bartter');
const gitelman = q('2023-002', 'Alcalosis metabólica con hipopotasemia e hipomagnesemia: síndrome de Gitelman');
const ajena = q('2023-003', 'Nefritis intersticial tras antibiótico con eosinofilia');
const relleno = Array.from({ length: 12 }, (_, i) => q(`2022-${100 + i}`, `Relleno distinto ${'abcdefghijkl'[i].repeat(6)}`, { asignatura: 'Otra' }));
const banco = [bartter, gitelman, ajena, ...relleno];
const intento = (preguntaId: string, fecha: string, extra: Partial<Intento> = {}): Intento => ({ id: preguntaId + fecha, preguntaId, fecha, elegida: 2, seguridad: 'dudo', ms: 60_000, modo: 'practica', ...extra });
const fallo = intento(bartter.id, '2026-12-20T10:00:00Z');
const de = (attempts: Intento[], id = bartter.id, questions = banco) => replayReview(questions, attempts).find((e) => e.question.id === id)!;
const con = (attempts: Intento[], extra = {}) => ({ questions: banco, attempts, parejas: [], ...extra });

describe('repaso por concepto', () => {
  it('saca otra que trate de lo mismo y nunca una que solo comparte el tema', () => {
    expect(sustituta(de([fallo]), con([fallo]))?.id).toBe(gitelman.id);
    const sinParecida = [bartter, ajena, ...relleno];
    expect(parecido(sinParecida, bartter.id, ajena.id)).toBeLessThan(PARECIDO_MINIMO);
    expect(sustituta(de([fallo], bartter.id, sinParecida), { questions: sinParecida, attempts: [fallo], parejas: [] })).toBeUndefined();
  });
  it('no usa una ya vista, ya elegida ni casi idéntica; una pareja revisada gana al parecido', () => {
    const vista = [fallo, intento(gitelman.id, '2026-12-19T10:00:00Z', { elegida: 1, seguridad: 'segura' })];
    expect(sustituta(de(vista), con(vista))).toBeUndefined();
    expect(sustituta(de([fallo]), con([fallo], { usadas: new Set([gitelman.id]) }))).toBeUndefined();
    expect(sustituta(de([fallo]), con([fallo], { parejas: [{ ids: [bartter.id, gitelman.id], repetida: true }] }))).toBeUndefined();
    expect(sustituta(de([fallo]), con([fallo], { parejas: [{ ids: [ajena.id, bartter.id] }] }))?.id).toBe(ajena.id);
  });
  it('acertar la otra aplaza la original, que después vuelve ella misma', () => {
    const otra = intento(gitelman.id, '2026-12-21T10:00:00Z', { elegida: 1, seguridad: 'segura', modo: 'repaso', repasaA: bartter.id });
    const entrada = de([fallo, otra]);
    expect(entrada.card.due.getTime()).toBeGreaterThan(Date.parse('2026-12-22T10:00:00Z'));
    expect(entrada.porOtra).toBe(true); expect(pasoDeRepaso(entrada, con([fallo, otra]))).toEqual({ tipo: 'pregunta', id: bartter.id, modo: 'repaso' });
    // La sustituta acertada con seguridad no se suma al repaso, y la original conserva su propia última respuesta.
    expect(de([fallo, otra], gitelman.id)).toBeUndefined(); expect(entrada.lastAttempt.id).toBe(fallo.id);
    const directa = intento(bartter.id, '2026-12-28T10:00:00Z', { elegida: 1, modo: 'repaso' });
    expect(de([fallo, otra, directa]).porOtra).toBe(false);
  });
  it('fallar la otra deja las dos para mañana, cada una en persona', () => {
    const otra = intento(gitelman.id, '2026-12-21T10:00:00Z', { modo: 'repaso', repasaA: bartter.id });
    const cola = todayQueue(replayReview(banco, [fallo, otra]), new Date('2026-12-22T12:00:00'));
    expect(cola.map((e) => e.question.id).sort()).toEqual([bartter.id, gitelman.id]);
    expect(cola.every((e) => !sustituta(e, con([fallo, otra])))).toBe(true);
  });
  it('en la sesión ocupa un solo paso, no se repite como nueva y se da por hecha al contestarla', () => {
    const ahora = new Date('2026-12-23T18:00:00');
    const sesion = crearSesion({ questions: banco, attempts: [fallo], cola: todayQueue(replayReview(banco, [fallo]), ahora), estructuras: [], tamano: 5, ahora });
    expect(sesion.pasos[0]).toEqual({ tipo: 'pregunta', id: gitelman.id, modo: 'repaso', repasaA: bartter.id });
    expect(sesion.pasos.filter((p) => p.tipo === 'pregunta' && p.id === gitelman.id)).toHaveLength(1); expect(sesion.pasos).toHaveLength(5);
    expect(rutaDe(sesion.pasos[0])).toBe('/pregunta/2023-002?modo=repaso&por=2022-001&sesion=1');
    expect(rutaDe(sesion.pasos[0], false)).toBe('/pregunta/2023-002?modo=repaso&por=2022-001');
    expect(rutaDe({ tipo: 'pregunta', id: bartter.id, modo: 'repaso' }, false)).toBe('/pregunta/2022-001?modo=repaso');
    expect(pendientes(sesion, [fallo, intento(gitelman.id, '2026-12-23T18:05:00', { repasaA: bartter.id })], [])).toHaveLength(4);
  });
  it('con el banco real no toca los cuadernos reservados y encuentra sustituta para una parte, no para todas', () => {
    const leer = (f: string) => JSON.parse(readFileSync(resolve(process.cwd(), '../../content', f), 'utf8'));
    const real = [2022, 2023, 2024, 2025, 2026].flatMap((a) => leer(`preguntas-${a}.json`) as Pregunta[]);
    const parejas = leer('parejas.json');
    const fallos = real.filter((x) => x.anio === 2022 && x.correcta && !x.imagen_pendiente).map((x) => intento(x.id, '2026-12-20T10:00:00Z', { elegida: null }));
    const otras = replayReview(real, fallos).map((e) => sustituta(e, { questions: real, attempts: fallos, parejas })).filter((x) => !!x);
    expect(otras.every((x) => x.anio !== 2026 && x.anio !== 2024)).toBe(true);
    expect(otras.length / fallos.length).toBeGreaterThan(0.05); expect(otras.length / fallos.length).toBeLessThan(0.3);
  });
});
