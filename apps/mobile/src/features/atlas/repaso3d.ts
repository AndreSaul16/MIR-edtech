import { createEmptyCard, Rating, type Card } from 'ts-fsrs';
import type { AtlasEvent } from '../../db';
import { orderedAttempts, planificador } from '../../lib/review';
import type { Intento, Pregunta } from '../../types';
import { ORGANOS } from './organos';
import { enlace3D, type EnlacesManuales } from './preguntas';
import type { Estructura, Organo } from './types';

export type EstructuraEnRepaso = { organo: Organo; estructura: Estructura; vence: Date };

/** Una pregunta fallada cuya estructura tiene pista también se repasa en el modelo. */
function semillas(questions: readonly Pregunta[], attempts: readonly Intento[], enlaces?: EnlacesManuales) {
  const clave = new Map(questions.map((q) => [q.id, q]));
  return orderedAttempts(attempts).flatMap((a) => {
    const q = clave.get(a.preguntaId);
    if (!q?.correcta || a.elegida === q.correcta) return [];
    const en3d = enlace3D(q, enlaces);
    return en3d?.estructura?.pista ? [{ clave: `${en3d.organo.id}:${en3d.estructura.id}`, fecha: a.fecha, fallos: undefined }] : [];
  });
}

/** Qué estructuras toca volver a localizar hoy, con el mismo FSRS que las preguntas. */
export function repasoAtlas(eventos: readonly AtlasEvent[], questions: readonly Pregunta[], attempts: readonly Intento[], enlaces?: EnlacesManuales, ahora = new Date()): EstructuraEnRepaso[] {
  const plan = planificador(); const cartas = new Map<string, Card>(); const dentro = new Set<string>();
  const suyos = eventos.flatMap((e) => e.tipo === 'estructura' && e.estructura ? [{ clave: `${e.organo}:${e.estructura}`, fecha: e.fecha, fallos: e.fallos ?? 0 }] : []);
  for (const e of [...suyos, ...semillas(questions, attempts, enlaces)].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha))) {
    // La pregunta solo apunta la estructura: no dice si sabes encontrarla.
    if (e.fallos === undefined && dentro.has(e.clave)) continue;
    if (e.fallos !== 0) dentro.add(e.clave);
    const cuando = new Date(e.fecha);
    const nota = e.fallos === 0 ? Rating.Good : e.fallos === 1 ? Rating.Hard : Rating.Again;
    cartas.set(e.clave, plan.next(cartas.get(e.clave) ?? createEmptyCard(cuando), cuando, nota).card);
  }
  const fin = new Date(ahora); fin.setHours(23, 59, 59, 999);
  return ORGANOS.flatMap((organo) => organo.estructuras.flatMap((estructura) => {
    const clave = `${organo.id}:${estructura.id}`; const carta = cartas.get(clave);
    return carta && dentro.has(clave) && carta.due <= fin ? [{ organo, estructura, vence: carta.due }] : [];
  })).sort((a, b) => a.vence.getTime() - b.vence.getTime());
}
