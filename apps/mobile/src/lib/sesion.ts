import type { AtlasEvent } from '../db';
import type { Intento, Pregunta } from '../types';
import { preguntasUtiles, type ReviewEntry } from './review';

export type Paso = { tipo: 'pregunta'; id: string; modo: 'repaso' | 'practica' } | { tipo: 'estructura'; organo: string; estructura: string };
export type Sesion = { creada: string; pasos: Paso[] };
export const TAMANOS = [5, 15, 30] as const;

/** Los dos cuadernos completos más recientes se guardan para simulacros, mientras no se hayan usado. */
export function aniosReservados(questions: readonly Pregunta[], attempts: readonly Intento[]): Set<number> {
  const anios = [...new Set(questions.map((q) => q.anio))];
  if (anios.length < 4) return new Set();
  const completos = anios.filter((a) => !questions.some((q) => q.anio === a && q.imagen_pendiente)).sort((a, b) => b - a).slice(0, 2);
  const usados = new Set(attempts.filter((a) => a.modo === 'simulacro').map((a) => Number(a.preguntaId.split('-')[0])));
  return new Set(completos.filter((a) => !usados.has(a)));
}

/** Práctica libre: los cuadernos reservados van al final. */
export function ordenDePractica(questions: readonly Pregunta[], attempts: readonly Intento[]): Pregunta[] {
  const reservados = aniosReservados(questions, attempts);
  const utiles = preguntasUtiles(questions);
  return [...utiles.filter((q) => !reservados.has(q.anio)), ...utiles.filter((q) => reservados.has(q.anio))];
}

/** Barajado estable: el mismo día sale lo mismo y no depende del orden del cuaderno. */
function huella(texto: string) {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

export function crearSesion({ questions, attempts, cola, estructuras, tamano, ahora = new Date() }: {
  questions: readonly Pregunta[]; attempts: readonly Intento[]; cola: readonly ReviewEntry[];
  estructuras: readonly { organo: string; estructura: string }[]; tamano: number; ahora?: Date;
}): Sesion {
  const vistas = new Set(attempts.map((a) => a.preguntaId));
  const reservados = aniosReservados(questions, attempts);
  const nuevas = preguntasUtiles(questions).filter((q) => !vistas.has(q.id))
    .map((q) => ({ q, orden: huella(`${q.id}${ahora.toDateString()}`) }))
    .sort((a, b) => Number(reservados.has(a.q.anio)) - Number(reservados.has(b.q.anio)) || a.orden - b.orden).map(({ q }) => q);
  const en3d = estructuras.slice(0, tamano < 10 ? 1 : 2);
  const huecos = tamano - en3d.length;
  // Siempre entra algo nuevo, salvo que no quede: solo repasar cansa y no hace avanzar el temario.
  const repaso = Math.min(cola.length, Math.max(Math.ceil(huecos * 0.7), huecos - nuevas.length));
  return {
    creada: ahora.toISOString(),
    pasos: [
      ...cola.slice(0, repaso).map((e): Paso => ({ tipo: 'pregunta', id: e.question.id, modo: 'repaso' })),
      ...nuevas.slice(0, huecos - repaso).map((q): Paso => ({ tipo: 'pregunta', id: q.id, modo: 'practica' })),
      ...en3d.map((e): Paso => ({ tipo: 'estructura', organo: e.organo, estructura: e.estructura })),
    ],
  };
}

/** Lo hecho se deduce de lo guardado: cerrar la app a medias no pierde nada. */
export function pendientes(sesion: Sesion, attempts: readonly Intento[], atlas: readonly AtlasEvent[]): Paso[] {
  const desde = Date.parse(sesion.creada);
  const hechas = new Set(attempts.filter((a) => Date.parse(a.fecha) >= desde).map((a) => a.preguntaId));
  const vistas = new Set(atlas.filter((e) => e.tipo === 'estructura' && Date.parse(e.fecha) >= desde).map((e) => `${e.organo}:${e.estructura}`));
  return sesion.pasos.filter((p) => p.tipo === 'pregunta' ? !hechas.has(p.id) : !vistas.has(`${p.organo}:${p.estructura}`));
}

export const esDeHoy = (sesion: Sesion, ahora = new Date()) => new Date(sesion.creada).toDateString() === ahora.toDateString();

export const rutaDe = (paso: Paso) => paso.tipo === 'pregunta'
  ? `/pregunta/${paso.id}?${paso.modo === 'repaso' ? 'modo=repaso&' : ''}sesion=1`
  : `/atlas/${paso.organo}?localiza=${paso.estructura}&volver=/sesion`;

/** Minutos previstos con tu ritmo; sin datos, el del examen (270 min para 210 preguntas). */
export function minutosPrevistos(pasos: number, attempts: readonly Intento[]) {
  const ms = attempts.filter((a) => a.ms > 0).slice(-60).map((a) => a.ms).sort((a, b) => a - b);
  const tipico = ms.length < 10 ? 77_000 : Math.min(150_000, Math.max(30_000, ms[Math.floor(ms.length / 2)]));
  return Math.max(1, Math.round(pasos * tipico / 60_000));
}
