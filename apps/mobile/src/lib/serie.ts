import { organoPorId } from '../features/atlas/organos';
import { preguntasDeOrgano, type EnlacesManuales } from '../features/atlas/preguntas';
import type { Intento, Pregunta } from '../types';
import { buscarPreguntas } from './buscar';
import { preguntasUtiles } from './review';
import { ordenDePractica } from './sesion';

/** De dónde viene una pregunta (búsqueda, órgano, asignatura o sesión): viaja en la URL para poder seguir la serie. */
export function contexto(search: URLSearchParams): string {
  const p = new URLSearchParams(search);
  for (const clave of ['modo', 'ver', 'n', 'por']) p.delete(clave);
  const texto = p.toString();
  return texto ? `?${texto}` : '';
}

export function serieDe(questions: readonly Pregunta[], attempts: readonly Intento[], search: URLSearchParams, enlaces?: EnlacesManuales): Pregunta[] {
  const organo = organoPorId(search.get('organo') ?? undefined);
  // Una búsqueda sigue el orden que se ve en la lista; la práctica libre deja los cuadernos reservados para el final.
  const base = organo || search.get('q') || search.get('anio') ? preguntasUtiles(questions) : ordenDePractica(questions, attempts);
  return buscarPreguntas(organo ? preguntasDeOrgano(base, organo, enlaces) : base, search.get('q') ?? '', { anio: Number(search.get('anio')) || undefined, asignatura: search.get('asignatura') ?? undefined });
}
