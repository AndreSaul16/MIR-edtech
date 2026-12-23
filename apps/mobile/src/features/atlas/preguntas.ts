import type { Pregunta } from '../../types';
import { ORGANOS, organoPorId } from './organos';
import type { Estructura, Organo } from './types';

/** Correcciones hechas a mano (content/enlaces3d.json): `null` quita el enlace automático. */
export type EnlaceManual = { organo: string; estructura?: string; localizar?: boolean };
export type EnlacesManuales = Record<string, EnlaceManual | null>;

const texto = (q: Pregunta) => `${q.enunciado} ${q.opciones.join(' ')}`;

/** Preguntas oficiales en las que el órgano es el tema: hace falta la asignatura y el término. */
export function preguntasDeOrgano(questions: readonly Pregunta[], organo: Organo, manuales: EnlacesManuales = {}): Pregunta[] {
  return questions.filter((q) => q.id in manuales ? manuales[q.id]?.organo === organo.id : organo.asignaturas.includes(q.asignatura) && organo.busca.test(q.enunciado));
}

/** En «señale la FALSA» la respuesta de la plantilla es justo la excepción. */
const PIDE_LA_EXCEPCION = /\bNO\b|\bFALS[AO]\b|\bINCORRECT[AO]\b|\bEXCEPTO\b|\bmenos (probable|frecuente|adecuad|indicad)|hacer?(ía)?n? dudar/;

/** La frase en la que se pregunta: el caso clínico menciona muchas estructuras de pasada. */
const loQuePide = (enunciado: string) => enunciado.trim().split(/(?<=[.:])\s+|(?=¿)/).filter(Boolean).at(-1) ?? '';

/** `localizar`: la respuesta oficial es esa estructura, así que después se puede pedir que la encuentre. */
export type Enlace3D = { organo: Organo; estructura?: Estructura; localizar?: boolean };

/**
 * Qué ver en 3D tras una pregunta: la estructura que nombra la frase final o, si no, la respuesta
 * correcta. Si ninguna es clara, solo el órgano: mejor eso que señalar algo que no viene al caso.
 */
export function enlace3D(q: Pregunta, manuales: EnlacesManuales = {}): Enlace3D | undefined {
  if (!q.correcta) return undefined;
  if (q.id in manuales) {
    const m = manuales[q.id]; const organo = organoPorId(m?.organo);
    return m && organo ? { organo, estructura: organo.estructuras.find((e) => e.id === m.estructura), localizar: m.localizar } : undefined;
  }
  const fuentes = PIDE_LA_EXCEPCION.test(q.enunciado) ? [loQuePide(q.enunciado)] : [loQuePide(q.enunciado), q.opciones[q.correcta - 1]];
  const candidatos = ORGANOS.filter((o) => o.asignaturas.includes(q.asignatura) && o.busca.test(texto(q)));
  for (const fuente of fuentes) {
    const halladas = candidatos.flatMap((organo) => organo.estructuras.flatMap((estructura) => {
      const donde = estructura.busca ? fuente.search(estructura.busca) : -1;
      return donde < 0 ? [] : [{ organo, estructura, donde }];
    })).sort((a, b) => a.donde - b.donde);
    if (halladas.length) return { organo: halladas[0].organo, estructura: halladas[0].estructura };
  }
  const organo = candidatos.find((o) => o.busca.test(q.enunciado));
  return organo && { organo };
}
