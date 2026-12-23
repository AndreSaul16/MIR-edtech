import type { Estructura, Organo } from './types';

export const RONDAS = 5;
/** A la primera, 2 puntos; con el nombre a la vista, 1. */
export const PUNTOS = [2, 1] as const;
export const TOTAL = RONDAS * PUNTOS[0];

/** Solo entran estructuras con pista clínica: preguntar «toca la aorta» no enseña nada. */
export function sortear(organo: Organo, azar: () => number = Math.random): Estructura[] {
  const bolsa = organo.estructuras.filter((e) => e.pista);
  for (let i = bolsa.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [bolsa[i], bolsa[j]] = [bolsa[j], bolsa[i]]; }
  return bolsa.slice(0, RONDAS);
}

export function veredicto(puntos: number) {
  if (puntos === TOTAL) return 'Pleno. Ni un fallo.';
  if (puntos >= TOTAL * 0.7) return 'Muy bien. Repite otro día para fijarlo.';
  if (puntos >= TOTAL * 0.4) return 'Vas por buen camino. La lección aclara lo que ha fallado.';
  return 'Empieza por la lección y vuelve: notarás la diferencia.';
}
