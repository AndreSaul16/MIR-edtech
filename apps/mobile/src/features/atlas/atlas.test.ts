import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Pregunta } from '../../types';
import { CICLO, fases, SALIDA, tanda, VIAJE } from './latido';
import { ORGANOS } from './organos';
import { enlace3D, preguntasDeOrgano } from './preguntas';
import { RONDAS, sortear } from './reto';

/** Nombres de nodo del GLB: cabecera de 12 bytes y primer bloque JSON. */
const nodos = (ruta: string) => {
  const b = readFileSync(ruta); const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as { nodes: { name?: string; mesh?: number; extras?: { capa: string; nombre: string } }[] };
  return json.nodes.filter((n) => n.mesh !== undefined);
};
const q = (extra: Partial<Pregunta>): Pregunta => ({ id: '2025-001', anio: 2025, num: 1, asignatura: 'Cardiología', tema: '', enunciado: '', opciones: ['a', 'b', 'c', 'd'], correcta: 1, ...extra } as Pregunta);

describe.each(ORGANOS.map((o) => [o.id, o] as const))('%s', (id, organo) => {
  const ids = new Set(organo.estructuras.map((e) => e.id));
  it('describe exactamente las estructuras del modelo', () => {
    expect([...ids].sort()).toEqual(nodos(`public/organos/${id}.glb`).map((n) => n.name).sort());
    expect(ids.size).toBe(organo.estructuras.length);
    expect(existsSync(`public/organos/${id}.webp`)).toBe(true);
  });
  it('no cita en la lección estructuras que no existen', () => {
    for (const p of organo.leccion) {
      const citadas = [...p.resaltar ?? [], ...p.ocultar ?? [], ...p.contexto ?? [], ...p.vista?.foco ?? [], ...(p.rutas ?? []).flatMap((r) => r.puntos.flatMap((x) => typeof x === 'string' ? [x] : 'tramo' in x ? [x.tramo] : []))];
      expect(citadas.filter((c) => !ids.has(c)), p.titulo).toEqual([]);
    }
  });
  it('sortea un reto completo, sin repetir y sin que la pista diga la respuesta', () => {
    const r = sortear(organo);
    expect(new Set(r.map((e) => e.id)).size).toBe(RONDAS);
    for (const e of organo.estructuras) if (e.pista) expect(e.pista.toLowerCase()).not.toContain(e.nombre.toLowerCase());
  });
});

it.each([...ORGANOS.map((o) => [o.id, 'VEC2']), ['cuerpo', 'SCALAR']])('la sombra precalculada va en todas las piezas: %s', (id, type) => {
  const b = readFileSync(`public/organos/${id}.glb`); const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as { meshes: { primitives: { attributes: Record<string, number> }[] }[]; accessors: { type: string; count: number; normalized?: boolean }[] };
  for (const { primitives: [{ attributes: a }] } of g.meshes) expect(g.accessors[a._SOMBRA]).toMatchObject({ type, normalized: true, count: g.accessors[a.POSITION].count });
});

it('la sangre solo cruza una válvula mientras está abierta', () => {
  const valvulas = { av: 0.35, semilunar: 0.7 }; const dt = 0.005; const cruces = { av: 0, semilunar: 0 };
  for (let s = 0; s < VIAJE - dt; s += dt) for (const parte of [0.05, 0.5, 0.95]) {
    const u = (t: number) => { const [a, b] = tanda(t, valvulas.av, valvulas.semilunar); return a + (b - a) * parte; };
    for (const v of ['av', 'semilunar'] as const) {
      if (!(u(s) < valvulas[v] && u(s + dt) >= valvulas[v] + 1e-9)) continue;
      cruces[v]++; expect(fases((s + dt / 2 + SALIDA) % CICLO)[v], `${v} a los ${s.toFixed(3)} s`).toBe(true);
    }
  }
  expect(cruces).toEqual({ av: 3, semilunar: 3 });
});

it('el cuerpo completo trae todas las capas y nombres en español', () => {
  const piezas = nodos('public/organos/cuerpo.glb');
  expect(new Set(piezas.map((p) => p.extras!.capa))).toEqual(new Set(['huesos', 'musculos', 'visceras', 'arterias', 'venas', 'nervioso']));
  expect(piezas.filter((p) => !p.extras!.nombre || /\b(muscle|artery|vein|bone|left|right|of)\b/i.test(p.extras!.nombre)).map((p) => p.extras!.nombre)).toEqual([]);
});

describe('relación con las preguntas oficiales', () => {
  it('enlaza la estructura de la respuesta correcta', () => {
    expect(enlace3D(q({ enunciado: 'Endocarditis en una persona que usa drogas por vía parenteral. ¿Válvula más afectada?', opciones: ['Mitral', 'Tricúspide', 'Aórtica', 'Pulmonar'], correcta: 2 }))?.estructura?.id).toBe('valvula_tricuspide');
  });
  it('no enlaza lo que solo aparece en un distractor', () => {
    expect(enlace3D(q({ enunciado: 'Paciente con dolor torácico y sospecha de infarto de miocardio.', opciones: ['Aspirina', 'Rotura del tabique', 'Reposo', 'Nada'], correcta: 1 }))).toEqual({ organo: ORGANOS[0] });
  });
  it('no confunde palabras que contienen el nombre ni enlaza la excepción de una pregunta negativa', () => {
    expect(enlace3D(q({ asignatura: 'Digestivo', enunciado: 'Sobre la cirrosis hepática, señale lo correcto:', opciones: ['Lo más importante es la abstinencia', 'b', 'c', 'd'] }))?.estructura).toBeUndefined();
    expect(enlace3D(q({ enunciado: 'Son causas de insuficiencia cardiaca con miocardio sano. Señale la que NO lo es:', opciones: ['Estenosis mitral', 'b', 'c', 'd'] }))?.estructura).toBeUndefined();
  });
  it('exige que la asignatura encaje', () => {
    expect(preguntasDeOrgano([q({ enunciado: 'Estenosis mitral', asignatura: 'Dermatología' }), q({ enunciado: 'Estenosis mitral' })], ORGANOS[0])).toHaveLength(1);
  });
});
