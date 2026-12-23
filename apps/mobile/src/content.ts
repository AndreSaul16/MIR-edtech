import sampleQuestions from './sample/preguntas-sample.json';
import sampleExplanations from './sample/explicaciones-sample.json';
import type { Explicacion, Pregunta } from './types';
import type { ContentSource } from './db';
import type { EnlacesManuales } from './features/atlas/preguntas';

/** Material curado a mano sobre las preguntas oficiales. Todo es opcional: sin él, la app funciona igual. */
export type Pareja = { ids: [string, string]; cambia: string; fijate: string; repetida?: boolean };
export type Extras = { parejas: Pareja[]; enlaces3d: EnlacesManuales; recortes: Record<string, string[]> };
export const SIN_EXTRAS: Extras = { parejas: [], enlaces3d: {}, recortes: {} };

export type Content = {
  extras?: Extras;
  questions: Pregunta[];
  explanations: Record<string, Explicacion>;
  source: ContentSource;
  years?: ContentYear[];
};
export type ContentYear = { year: number; explanations: boolean };
export type ContentManifest = { years: ContentYear[]; extras?: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
const isText = (value: unknown): value is string => typeof value === 'string';
const optionalText = (value: unknown) => value === undefined || isText(value);

export function isQuestion(value: unknown): value is Pregunta {
  if (!isRecord(value)) return false;
  return isText(value.id) && Number.isInteger(value.anio) && Number.isInteger(value.num)
    && isText(value.enunciado) && Array.isArray(value.opciones)
    && value.opciones.length === 4 && value.opciones.every(isText)
    && [null, 1, 2, 3, 4].includes(value.correcta as number | null)
    && typeof value.reserva === 'boolean' && isText(value.asignatura) && isText(value.tema)
    && optionalText(value.imagen) && optionalText(value.bibliografia)
    && (value.imagen_pendiente === undefined || typeof value.imagen_pendiente === 'boolean');
}

export function isExplanation(value: unknown): value is Explicacion {
  if (!isRecord(value)) return false;
  return ['id', 'clave', 'por_que_correcta', 'perla'].every((key) => isText(value[key]))
    && isRecord(value.por_que_no) && Object.values(value.por_que_no).every(isText)
    && isRecord(value.visual) && ['mermaid', 'tabla', 'ninguno'].includes(String(value.visual.tipo))
    && isText(value.visual.contenido) && Array.isArray(value.que_mirar) && value.que_mirar.every(isText)
    && isRecord(value.posible_desactualizada) && typeof value.posible_desactualizada.marca === 'boolean'
    && isText(value.posible_desactualizada.motivo) && ['alta', 'media', 'baja'].includes(String(value.confianza));
}

// Validate the bundled fixtures too: a broken fixture must fail loudly in development/tests.
if (!sampleQuestions.every(isQuestion) || !sampleExplanations.every(isExplanation)) {
  throw new Error('Los datos de demostración no cumplen el esquema.');
}

export const sampleContent: Content = {
  questions: sampleQuestions as Pregunta[],
  explanations: Object.fromEntries(sampleExplanations.map((explanation) => [explanation.id, explanation as Explicacion])),
  source: 'demo',
};

async function fetchJson(path: string): Promise<unknown> {
  const response = await fetch(path, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw new Error(`Contenido no disponible: ${response.status}`);
  return response.json();
}

export async function loadManifest(): Promise<ContentManifest | undefined> {
  // Avoid Vite's HTML fallback when developing without staged content.
  const response = await fetch('/content/manifest.json', { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(4000) });
  // Only a genuinely absent manifest enables the bundled development demo.
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`Índice no disponible: ${response.status}`);
  const manifest: unknown = await response.json();
  if (!isRecord(manifest) || !Array.isArray(manifest.years) || !manifest.years.every((entry) =>
    isRecord(entry) && Number.isInteger(entry.year) && typeof entry.explanations === 'boolean')
    || new Set(manifest.years.map((entry) => entry.year)).size !== manifest.years.length) {
    throw new Error('El índice de contenido no cumple el esquema.');
  }
  return manifest as ContentManifest;
}

export async function loadContent(year = 2026, manifest?: ContentManifest): Promise<Content> {
  const index = manifest ?? await loadManifest();
  if (!index) return sampleContent;
  const entry = index.years.find((item) => item.year === year);
  if (!entry) throw new Error(`El año ${year} no está publicado.`);
  const [questionResult, explanationResult] = await Promise.allSettled([
    fetchJson(`/content/preguntas-${year}.json`),
    entry.explanations ? fetchJson(`/content/explicaciones-${year}.json`) : Promise.resolve([]),
  ]);
  if (questionResult.status !== 'fulfilled') throw questionResult.reason;
  const questions: unknown = questionResult.value;
  if (!Array.isArray(questions) || questions.length === 0 || !questions.every(isQuestion)
    || questions.some((q) => q.anio !== year)
    || new Set(questions.map((q) => q.id)).size !== questions.length) throw new Error(`Preguntas de ${year} no válidas.`);
  const explanations: Record<string, Explicacion> = {};
  // Never attach a sample explanation to an official question with the same ID.
  if (explanationResult.status === 'fulfilled' && Array.isArray(explanationResult.value)) {
    for (const explanation of explanationResult.value) {
      if (isExplanation(explanation) && questions.some((q) => q.id === explanation.id)) {
        explanations[explanation.id] = explanation;
      }
    }
  }
  return { questions: [...questions].sort((a, b) => a.num - b.num), explanations, source: 'oficial', years: index.years };
}

const esPareja = (v: unknown): v is Pareja => isRecord(v) && Array.isArray(v.ids) && v.ids.length === 2 && v.ids.every(isText) && isText(v.cambia) && isText(v.fijate);
const esEnlace = (v: unknown) => v === null || (isRecord(v) && isText(v.organo) && optionalText(v.estructura));

export async function loadExtras(manifest: ContentManifest): Promise<Extras> {
  const pedir = async (nombre: string) => manifest.extras?.includes(nombre) ? fetchJson(`/content/${nombre}.json`).catch(() => undefined) : undefined;
  const [parejas, enlaces3d, recortes] = await Promise.all(['parejas', 'enlaces3d', 'recortes'].map(pedir));
  const filtrar = <T,>(valor: unknown, vale: (v: unknown) => boolean) => (isRecord(valor) ? Object.fromEntries(Object.entries(valor).filter(([, v]) => vale(v))) : {}) as Record<string, T>;
  return {
    parejas: Array.isArray(parejas) ? parejas.filter(esPareja) : [],
    enlaces3d: filtrar(enlaces3d, esEnlace),
    recortes: filtrar(recortes, (v) => Array.isArray(v) && v.length > 0 && v.every(isText)),
  };
}

export function imageUrl(image: string): string {
  return image.startsWith('/') ? image : `/content/${image}`;
}
