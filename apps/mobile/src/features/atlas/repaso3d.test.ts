import { describe, expect, it } from 'vitest';
import type { AtlasEvent } from '../../db';
import type { Intento, Pregunta } from '../../types';
import { ORGANOS } from './organos';
import { enlace3D, preguntasDeOrgano } from './preguntas';
import { repasoAtlas } from './repaso3d';

const corazon = ORGANOS.find((o) => o.id === 'corazon')!; const pieza = corazon.estructuras.find((e) => e.pista)!;
const evento = (dia: number, fallos: number): AtlasEvent => ({ id: `${dia}-${fallos}`, organo: 'corazon', tipo: 'estructura', estructura: pieza.id, fallos, fecha: new Date(2026, 11, dia, 10).toISOString() });
const hoy = (dia: number) => new Date(2026, 11, dia, 12);
const ids = (eventos: AtlasEvent[], dia: number) => repasoAtlas(eventos, [], [], {}, hoy(dia)).map((e) => e.estructura.id);

describe('repaso en 3D', () => {
  it('lo que no encuentras vuelve otro día y se aleja cuando lo aciertas', () => {
    expect(ids([evento(1, 2)], 1)).toEqual([]);
    expect(ids([evento(1, 2)], 4)).toEqual([pieza.id]);
    expect(ids([evento(1, 2), evento(4, 0)], 5)).toEqual([]);
    expect(ids([evento(1, 2), evento(4, 0)], 31)).toEqual([pieza.id]);
  });
  it('lo acertado a la primera no entra, y las lecciones y retos antiguos no estorban', () => {
    expect(ids([evento(1, 0)], 31)).toEqual([]);
    expect(ids([{ id: 'r', organo: 'corazon', tipo: 'reto', puntos: 2, total: 10, fecha: evento(1, 0).fecha }], 31)).toEqual([]);
  });
  it('una pregunta fallada trae su estructura; acertada, no', () => {
    const q = { id: '2024-900', anio: 2024, num: 1, asignatura: 'Cardiología', tema: '', enunciado: 'x', opciones: ['a', 'b', 'c', 'd'], correcta: 1 } as Pregunta;
    const enlaces = { [q.id]: { organo: 'corazon', estructura: pieza.id, localizar: true } };
    const intento = (elegida: 1 | 2) => [{ id: 'i', preguntaId: q.id, elegida, fecha: evento(1, 0).fecha, seguridad: 'dudo', ms: 1, modo: 'practica' }] as Intento[];
    expect(repasoAtlas([], [q], intento(2), enlaces, hoy(5)).map((e) => e.estructura.id)).toEqual([pieza.id]);
    expect(repasoAtlas([], [q], intento(1), enlaces, hoy(5))).toEqual([]);
    expect(enlace3D(q, enlaces)).toMatchObject({ estructura: { id: pieza.id }, localizar: true });
    expect(enlace3D({ ...q, enunciado: `insuficiencia cardíaca y ${pieza.nombre}` }, { [q.id]: null })).toBeUndefined();
    expect(preguntasDeOrgano([q], corazon, enlaces)).toEqual([q]); expect(preguntasDeOrgano([q], corazon, { [q.id]: null })).toEqual([]);
  });
});
