import type { AtlasEvent } from '../../db';
import { isExamMarker } from '../../lib/simulacro';
import type { Intento, Pregunta } from '../../types';

/** Portado de gamification-svc (ADR-010): solo te comparas contigo, sin clasificaciones. */
const dia = (fecha: string | Date) => { const d = new Date(fecha); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000); };

export function racha(fechas: readonly string[], ahora = new Date()) {
  const dias = [...new Set(fechas.map(dia))].sort((a, b) => a - b);
  let mejor = 0; let seguida = 0; let previo: number | undefined;
  for (const d of dias) { seguida = previo !== undefined && d === previo + 1 ? seguida + 1 : 1; mejor = Math.max(mejor, seguida); previo = d; }
  const hoy = dia(ahora);
  // Hoy aún sin estudiar no rompe la racha.
  return { actual: previo !== undefined && previo >= hoy - 1 ? seguida : 0, mejor, hoy: previo === hoy };
}

export const nivelDe = (xp: number) => Math.max(1, Math.floor((xp / 100) ** (2 / 3)));
const xpDeNivel = (nivel: number) => nivel <= 1 ? 0 : Math.ceil(100 * nivel ** 1.5);

/** Fallada alguna vez y acertada después. */
function saldadas(ordenados: readonly Intento[], clave: Map<string, Pregunta>) {
  const falladas = new Set<string>(); const ok = new Set<string>();
  for (const a of ordenados) {
    if (a.elegida !== clave.get(a.preguntaId)!.correcta) falladas.add(a.preguntaId); else if (falladas.has(a.preguntaId)) ok.add(a.preguntaId);
  }
  return ok.size;
}

export type Logro = { id: string; nombre: string; detalle: string; progreso: number; meta: number };

export function resumen(intentos: readonly Intento[], atlas: readonly AtlasEvent[], questions: readonly Pregunta[], organos: number, ahora = new Date()) {
  const clave = new Map(questions.filter((q) => q.correcta !== null).map((q) => [q.id, q]));
  const validos = intentos.filter((a) => !isExamMarker(a) && clave.has(a.preguntaId)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const aciertos = validos.filter((a) => a.elegida === clave.get(a.preguntaId)!.correcta).length;
  const lecciones = new Set(atlas.filter((e) => e.tipo === 'leccion').map((e) => e.organo));
  const retos = atlas.filter((e) => e.tipo === 'reto');
  const perfectos = new Set(retos.filter((e) => e.total && e.puntos === e.total).map((e) => e.organo));
  // Repetir una lección no suma; del reto cuenta la mejor marca de cada órgano. Sin premio a la velocidad.
  const mejorReto = new Map<string, number>(); for (const e of retos) mejorReto.set(e.organo, Math.max(mejorReto.get(e.organo) ?? 0, e.puntos ?? 0));
  const xp = aciertos * 10 + (validos.length - aciertos) * 3 + lecciones.size * 40 + [...mejorReto.values()].reduce((a, b) => a + b * 5, 0);
  const nivel = nivelDe(xp); const suelo = xpDeNivel(nivel); const techo = xpDeNivel(nivel + 1);
  const r = racha([...validos, ...atlas].map((e) => e.fecha), ahora);
  const asignaturas = new Set(validos.map((a) => clave.get(a.preguntaId)!.asignatura)).size;
  const logro = (id: string, nombre: string, detalle: string, valor: number, meta: number): Logro => ({ id, nombre, detalle, progreso: Math.min(valor, meta), meta });
  return {
    xp, nivel, avance: (xp - suelo) / (techo - suelo), faltan: techo - xp, racha: r,
    logros: [
      logro('racha-3', 'Tres seguidos', '3 días seguidos estudiando', r.mejor, 3),
      logro('racha-7', 'Semana redonda', '7 días seguidos estudiando', r.mejor, 7),
      logro('racha-30', 'Un mes sin fallar', '30 días seguidos estudiando', r.mejor, 30),
      logro('cien', 'Centenar', '100 preguntas respondidas', validos.length, 100),
      logro('saldada', 'Cuenta saldada', '10 fallos que ya aciertas', saldadas(validos, clave), 10),
      logro('explora', 'Visión amplia', 'Preguntas de 10 asignaturas', asignaturas, 10),
      logro('leccion', 'Primera disección', 'Una lección 3D completada', lecciones.size, 1),
      logro('anatomia', 'Anatomía completa', 'Todas las lecciones 3D', lecciones.size, organos),
      logro('ojo-clinico', 'Ojo clínico', 'Un reto 3D sin un fallo', perfectos.size, 1),
    ],
  };
}

/** Trazado bayesiano de conocimiento (knowledge_tracing.py). Azar al 25 %: el MIR tiene cuatro opciones. */
const BKT = { inicial: 0.1, azar: 0.25, desliz: 0.1, aprende: 0.2 };
export const MINIMO = 5;

export function dominio(intentos: readonly Intento[], questions: readonly Pregunta[]) {
  const clave = new Map(questions.filter((q) => q.correcta !== null).map((q) => [q.id, q]));
  const estado = new Map<string, { p: number; n: number }>();
  // De cada pregunta cuenta solo la última vez: acertar cinco veces la misma no es dominar la asignatura.
  const ultimas = new Map([...intentos].sort((x, y) => x.fecha.localeCompare(y.fecha)).map((a) => [a.preguntaId, a]));
  for (const a of [...ultimas.values()].sort((x, y) => x.fecha.localeCompare(y.fecha))) {
    const q = clave.get(a.preguntaId); if (!q) continue;
    const e = estado.get(q.asignatura) ?? { p: BKT.inicial, n: 0 };
    const si = a.elegida === q.correcta;
    const sabe = e.p * (si ? 1 - BKT.desliz : BKT.desliz); const noSabe = (1 - e.p) * (si ? BKT.azar : 1 - BKT.azar);
    const post = sabe / (sabe + noSabe);
    estado.set(q.asignatura, { p: post + (1 - post) * BKT.aprende, n: e.n + 1 });
  }
  return [...new Set(questions.map((q) => q.asignatura))].map((asignatura) => ({ asignatura, ...estado.get(asignatura) ?? { p: 0, n: 0 } }))
    .sort((a, b) => Number(b.n >= MINIMO) - Number(a.n >= MINIMO) || a.p - b.p || b.n - a.n || a.asignatura.localeCompare(b.asignatura));
}
