import type { Pregunta } from '../types';

export const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Todas las palabras tienen que aparecer, sin importar tildes ni orden. */
export function buscarPreguntas(questions: readonly Pregunta[], texto: string, filtro: { anio?: number; asignatura?: string } = {}) {
  const palabras = normalizar(texto).split(/\s+/).filter(Boolean);
  return questions.filter((q) => {
    if (filtro.anio && q.anio !== filtro.anio) return false;
    if (filtro.asignatura && q.asignatura !== filtro.asignatura) return false;
    if (!palabras.length) return true;
    const donde = normalizar(`${q.id} ${q.asignatura} ${q.tema} ${q.enunciado} ${q.opciones.join(' ')}`);
    return palabras.every((p) => donde.includes(p));
  });
}
