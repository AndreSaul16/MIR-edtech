import { describe, expect, it } from 'vitest';
import type { AtlasEvent } from '../db';
import type { Intento, Pregunta } from '../types';
import { replayReview, todayQueue } from './review';
import { contexto, serieDe } from './serie';
import { aniosReservados, crearSesion, esDeHoy, minutosPrevistos, ordenDePractica, pendientes, rutaDe } from './sesion';

const ahora = new Date('2026-12-23T18:00:00');
const banco = [2026, 2025, 2024, 2023, 2022].flatMap((anio) => Array.from({ length: 40 }, (_, i) => ({ id: `${anio}-${String(i + 1).padStart(3, '0')}`, anio, num: i + 1, enunciado: `caso ${i}`, opciones: ['a', 'b', 'c', 'd'], correcta: i === 5 ? null : 1, reserva: false, asignatura: i % 2 ? 'Cardiología' : 'Nefrología', tema: 't', imagen_pendiente: anio === 2025 && i < 3 }) as Pregunta));
const intento = (preguntaId: string, fecha: string, extra: Partial<Intento> = {}): Intento => ({ id: preguntaId + fecha, preguntaId, fecha, elegida: 2, seguridad: 'dudo', ms: 60_000, modo: 'practica', ...extra });
const crear = (attempts: Intento[], tamano: number, estructuras: { organo: string; estructura: string }[] = []) => crearSesion({ questions: banco, attempts, cola: todayQueue(replayReview(banco, attempts), ahora), estructuras, tamano, ahora });

describe('sesión del día', () => {
  it('guarda los dos cuadernos completos más recientes para simulacros hasta que se usan', () => {
    expect([...aniosReservados(banco, [])]).toEqual([2026, 2024]);
    expect([...aniosReservados(banco, [intento('2026-001', '2026-12-01T10:00:00Z', { modo: 'simulacro', simulacroId: 's' })])]).toEqual([2024]);
    expect(crear([], 30).pasos.every((p) => p.tipo === 'pregunta' && !/^202[46]/.test(p.id))).toBe(true);
    expect(ordenDePractica(banco, []).at(-1)!.anio).toBe(2024);
  });
  it('mezcla repaso y preguntas nuevas, sin anuladas, sin imagen pendiente ni repetidas', () => {
    const fallos = banco.filter((q) => q.anio === 2022 && q.correcta).map((q) => intento(q.id, '2026-12-20T10:00:00Z'));
    const { pasos } = crear(fallos, 15, [{ organo: 'corazon', estructura: 'aorta' }]);
    expect(pasos).toHaveLength(15);
    const n = (modo: string) => pasos.filter((p) => p.tipo === 'pregunta' && p.modo === modo).length;
    expect([n('repaso'), n('practica'), pasos.filter((p) => p.tipo === 'estructura').length]).toEqual([10, 4, 1]);
    const ids = crear([], 30).pasos.map((p) => p.tipo === 'pregunta' ? p.id : '');
    expect(new Set(ids).size).toBe(30); expect(ids.some((id) => id.endsWith('-006') || ['2025-001', '2025-002', '2025-003'].includes(id))).toBe(false);
  });
  it('si no quedan preguntas nuevas, completa con repaso', () => {
    const todas = banco.map((q) => intento(q.id, '2026-12-20T10:00:00Z'));
    expect(crear(todas, 15).pasos.every((p) => p.tipo === 'pregunta' && p.modo === 'repaso')).toBe(true);
    expect(crear(todas, 15).pasos).toHaveLength(15);
  });
  it('sabe por dónde vas aunque se cierre la app', () => {
    const sesion = crear([], 5, [{ organo: 'corazon', estructura: 'aorta' }]); const [uno] = sesion.pasos;
    const id = uno.tipo === 'pregunta' ? uno.id : '';
    expect(pendientes(sesion, [intento(id, '2026-12-22T10:00:00Z')], [])).toHaveLength(5);
    expect(pendientes(sesion, [intento(id, new Date(ahora.getTime() + 1000).toISOString())], [])).toHaveLength(4);
    const visto = { id: 'e', organo: 'corazon', tipo: 'estructura', estructura: 'aorta', fallos: 2, fecha: new Date(ahora.getTime() + 1000).toISOString() } as AtlasEvent;
    expect(pendientes(sesion, [], [visto])).toHaveLength(4);
    expect(esDeHoy(sesion, ahora)).toBe(true); expect(esDeHoy(sesion, new Date('2026-12-24T00:10:00'))).toBe(false);
    expect(rutaDe({ tipo: 'estructura', organo: 'corazon', estructura: 'aorta' })).toBe('/atlas/corazon?localiza=aorta&volver=/sesion');
  });
  it('estima los minutos con tu ritmo y, sin datos, con el del examen', () => {
    expect(minutosPrevistos(15, [])).toBe(19);
    expect(minutosPrevistos(10, Array.from({ length: 12 }, (_, i) => intento(`x${i}`, '2026-12-20T10:00:00Z')))).toBe(10);
  });
});

describe('series', () => {
  it('sigue la búsqueda o la asignatura y conserva de dónde vienes', () => {
    const de = (s: string) => serieDe(banco, [], new URLSearchParams(s));
    expect(new Set(de('asignatura=Cardiología').map((q) => q.asignatura))).toEqual(new Set(['Cardiología']));
    expect(de('anio=2026').map((q) => q.num).slice(0, 6)).toEqual([1, 2, 3, 4, 5, 7]);
    expect(contexto(new URLSearchParams('modo=repaso&ver=80&q=mitral&asignatura=Cardiología'))).toBe('?q=mitral&asignatura=Cardiolog%C3%ADa');
    expect(contexto(new URLSearchParams(''))).toBe('');
  });
});
