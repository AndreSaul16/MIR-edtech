import Dexie, { type EntityTable } from 'dexie';
import { decodeExamAction, deriveExam, isExamMarker } from './lib/simulacro';
import type { Answer, Confidence, Intento, Mode } from './types';

export type ContentSource = 'demo' | 'oficial';
export type StoredAttempt = Intento & { pendiente: 0 | 1; origen: ContentSource };
export type StoredReport = { id: string; preguntaId: string; texto: string; creadoEn: string; pendiente: 0 | 1; origen: ContentSource };
/** Actividad en el atlas 3D. Local: todavía no se sincroniza. */
export type AtlasEvent = {
  id: string; organo: string; tipo: 'leccion' | 'reto' | 'estructura'; fecha: string;
  puntos?: number; total?: number;
  /** Solo en «estructura»: cuál se buscaba, cuántos fallos hubo (2 = no la encontró) y qué se tocó por error. */
  estructura?: string; fallos?: number; tocada?: string;
};
export type StateEntry = { key: string; value: unknown };

export class MirDatabase extends Dexie {
  intentos!: EntityTable<StoredAttempt, 'id'>;
  estado!: EntityTable<StateEntry, 'key'>;
  reportes!: EntityTable<StoredReport, 'id'>;
  atlas!: EntityTable<AtlasEvent, 'id'>;

  constructor(name = 'mir-visual') {
    super(name);
    this.version(1).stores({
      intentos: 'id, pendiente, preguntaId, fecha, origen',
      estado: 'key',
    });
    this.version(2).stores({
      intentos: 'id, pendiente, preguntaId, fecha, origen, simulacroId',
      estado: 'key',
      reportes: 'id, pendiente, preguntaId, creadoEn, origen',
    });
    this.version(3).stores({ atlas: 'id, organo, fecha' });
  }
}

export const db = new MirDatabase();

export async function getState<T>(key: string): Promise<T | undefined> {
  return (await db.estado.get(key))?.value as T | undefined;
}

export async function setState(key: string, value: unknown): Promise<void> {
  await db.estado.put({ key, value });
}

export type QuestionDraft = {
  fingerprint: string;
  elegida: Answer | null | undefined;
  seguridad?: Confidence;
  elapsedMs: number;
};

export function draftKey(source: ContentSource, id: string, mode: Mode, simulacroId?: string) {
  return `draft:${source}:${mode}:${id}${simulacroId ? `:${simulacroId}` : ''}`;
}

/** Only add events. Sync may update metadata, never overwrite an answer event.
 * Keep demo events distinguishable so a future uploader can exclude them.
 */
export async function saveAttempt(
  input: Omit<Intento, 'id' | 'fecha'>,
  source: ContentSource,
): Promise<StoredAttempt> {
  const attempt: StoredAttempt = {
    ...input,
    ms: Math.max(0, Math.round(input.ms)),
    id: crypto.randomUUID(),
    fecha: new Date().toISOString(),
    pendiente: 1,
    origen: source,
  };
  await db.transaction('rw', db.intentos, db.estado, async () => {
    if (input.simulacroId && !isExamMarker(attempt)) {
      const events = await db.intentos.where('simulacroId').equals(input.simulacroId).toArray();
      const session = deriveExam(events, input.simulacroId, Date.now());
      if (session?.finished || session?.paused) throw new Error('El simulacro ha terminado o está en pausa.');
    }
    await db.intentos.add(attempt);
    const action = decodeExamAction(input.preguntaId);
    if (action?.type === 'simulacro_iniciado' && input.simulacroId) {
      await db.estado.put({ key: `simulacro_iniciado:${input.simulacroId}`, value: { year: action.year, startedAt: attempt.fecha } });
    }
    if (!input.preguntaId.startsWith('__mir_simulacro_v1__:')) {
      await db.estado.put({ key: `lastQuestion:${source}`, value: input.preguntaId });
      await db.estado.put({ key: `resume:${source}`, value: { id: input.preguntaId, at: attempt.fecha } });
    }
    await db.estado.delete(draftKey(source, input.preguntaId, input.modo, input.simulacroId));
  });
  window.dispatchEvent(new Event('mir:attempt'));
  return attempt;
}

export async function saveReport(preguntaId: string, texto: string, origen: ContentSource) {
  const report: StoredReport = { id: crypto.randomUUID(), preguntaId, texto: texto.trim(), creadoEn: new Date().toISOString(), pendiente: 1, origen };
  await db.reportes.add(report);
  window.dispatchEvent(new Event('mir:report'));
  return report;
}

export async function saveAtlasEvent(event: Omit<AtlasEvent, 'id' | 'fecha'>) {
  await db.atlas.add({ ...event, id: crypto.randomUUID(), fecha: new Date().toISOString() });
}
