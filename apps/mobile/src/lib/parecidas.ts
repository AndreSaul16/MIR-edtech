import type { Intento, Pregunta } from '../types';
import { normalizar } from './buscar';
import { aniosReservados, preguntasUtiles, type ReviewEntry } from './review';

/**
 * Por debajo, compartir tema no basta: en «Cardiopatía isquémica» saldría un antiinflamatorio en lugar de un infarto.
 * Leídas a mano, entre 0,10 y 0,15 la mitad de las parejas no trataban de lo mismo; desde 0,18, casi todas sí.
 * Lo supera una de cada diez preguntas fuera de los cuadernos reservados; las demás vuelven tal cual.
 */
export const PARECIDO_MINIMO = 0.18;

type Texto = { palabras: Set<string>; norma: number };
type Indice = { textos: Map<string, Texto>; peso: Map<string, number> };
const indices = new WeakMap<readonly Pregunta[], Indice>();

/** Las palabras raras pesan más: «Bartter» dice de qué va una pregunta; «paciente», no. */
function indexar(questions: readonly Pregunta[]): Indice {
  const hecho = indices.get(questions); if (hecho) return hecho;
  const palabras = new Map(preguntasUtiles(questions).map((q) => [q.id, new Set(normalizar(`${q.enunciado} ${q.opciones.join(' ')}`).match(/[a-z]{5,}/g) ?? [])]));
  const veces = new Map<string, number>();
  for (const s of palabras.values()) for (const p of s) veces.set(p, (veces.get(p) ?? 0) + 1);
  const peso = new Map([...veces].map(([p, n]) => [p, Math.log(palabras.size / n) ** 2]));
  const textos = new Map([...palabras].map(([id, s]) => [id, { palabras: s, norma: Math.sqrt([...s].reduce((t, p) => t + peso.get(p)!, 0)) }]));
  const indice = { textos, peso }; indices.set(questions, indice);
  return indice;
}

/** 0 = nada en común, 1 = el mismo texto. */
export function parecido(questions: readonly Pregunta[], a: string, b: string): number {
  const { textos, peso } = indexar(questions); const x = textos.get(a); const y = textos.get(b);
  if (!x?.norma || !y?.norma) return 0;
  let comun = 0; for (const p of x.palabras) if (y.palabras.has(p)) comun += peso.get(p)!;
  return comun / (x.norma * y.norma);
}

type Pareja = { ids: readonly [string, string]; repetida?: boolean };

/**
 * Otra pregunta oficial sobre lo mismo, para que el repaso no premie recordar «era la 2».
 * Solo si no se ha visto y no es de un cuaderno reservado; si no hay ninguna que se parezca de verdad, no hay sustituta.
 */
export function sustituta(entry: ReviewEntry, { questions, attempts, parejas, usadas = new Set() }: {
  questions: readonly Pregunta[]; attempts: readonly Intento[]; parejas: readonly Pareja[]; usadas?: ReadonlySet<string>;
}): Pregunta | undefined {
  // Después de una sustituta toca la propia pregunta: hay que comprobar que también esa se sabe.
  if (entry.porOtra) return undefined;
  const { id, asignatura, tema } = entry.question;
  const vistas = new Set(attempts.map((a) => a.preguntaId)); const reservados = aniosReservados(questions, attempts);
  const suyas = parejas.filter((p) => p.ids.includes(id));
  const gemelas = new Set(suyas.filter((p) => !p.repetida).flatMap((p) => p.ids));
  const iguales = new Set(suyas.filter((p) => p.repetida).flatMap((p) => p.ids));
  let mejor: { q: Pregunta; valor: number } | undefined;
  for (const q of preguntasUtiles(questions)) {
    if (q.id === id || vistas.has(q.id) || usadas.has(q.id) || iguales.has(q.id) || reservados.has(q.anio)) continue;
    const gemela = gemelas.has(q.id);
    if (!gemela && (q.asignatura !== asignatura || q.tema !== tema)) continue;
    // Una pareja leída y elegida a mano gana siempre al parecido del texto.
    const valor = gemela ? 2 : parecido(questions, id, q.id);
    if (valor >= PARECIDO_MINIMO && valor > (mejor?.valor ?? 0)) mejor = { q, valor };
  }
  return mejor?.q;
}

export type PasoRepaso = { tipo: 'pregunta'; id: string; modo: 'repaso'; repasaA?: string };
export function pasoDeRepaso(entry: ReviewEntry, con: Parameters<typeof sustituta>[1]): PasoRepaso {
  const otra = sustituta(entry, con);
  return { tipo: 'pregunta', id: otra?.id ?? entry.question.id, modo: 'repaso', ...(otra ? { repasaA: entry.question.id } : {}) };
}
