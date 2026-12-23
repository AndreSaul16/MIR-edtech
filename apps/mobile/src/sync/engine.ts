import { decodeExamAction } from '../lib/simulacro';
import type { MirDatabase, StoredAttempt, StoredReport } from '../db';

export type RemoteAttempt = {
  id: string; pregunta_id: string; fecha: string; elegida: StoredAttempt['elegida'];
  seguridad: StoredAttempt['seguridad']; ms: number; modo: StoredAttempt['modo']; simulacro_id: string | null;
};
export type ReceivedAttempt = RemoteAttempt & { recibido_en: string };
export type RemoteReport = { id: string; pregunta_id: string; texto: string; creado_en: string };
// Compound cursor prevents losing equal timestamps across page boundaries.
export type SyncCursor = { receivedAt: string; id: string };
export interface SyncRemote {
  pushAttempts(rows: RemoteAttempt[]): Promise<void>;
  pushReports(rows: RemoteReport[]): Promise<void>;
  pullAttempts(cursor?: SyncCursor): Promise<ReceivedAttempt[]>;
}
export function toRemoteAttempt(a: StoredAttempt): RemoteAttempt {
  return { id: a.id, pregunta_id: a.preguntaId, fecha: a.fecha, elegida: a.elegida, seguridad: a.seguridad,
    ms: a.ms, modo: a.modo, simulacro_id: a.simulacroId ?? null };
}
export function fromRemoteAttempt(a: ReceivedAttempt): StoredAttempt {
  return { id: a.id, preguntaId: a.pregunta_id, fecha: new Date(a.fecha).toISOString(), elegida: a.elegida, seguridad: a.seguridad,
    ms: a.ms, modo: a.modo, ...(a.simulacro_id ? { simulacroId: a.simulacro_id } : {}), origen: 'oficial', pendiente: 0 };
}
export const toRemoteReport = (r: StoredReport): RemoteReport => ({ id: r.id, pregunta_id: r.preguntaId, texto: r.texto, creado_en: r.creadoEn });
export const cursorKey = (userId: string) => `sync:cursor:${userId}`;

export class SyncEngine {
  private running?: Promise<void>;
  private requested = false;
  constructor(private database: MirDatabase, private remote: SyncRemote, private userId: string) {}
  sync(): Promise<void> {
    this.requested = true;
    if (this.running) return this.running;
    this.running = (async () => {
      do { this.requested = false; await this.perform(); } while (this.requested);
    })().finally(() => { this.running = undefined; });
    return this.running;
  }
  private async perform() {
    const database = this.database;
    const attempts = (await database.intentos.where('pendiente').equals(1).toArray()).filter((a) => a.origen === 'oficial');
    const reports = (await database.reportes.where('pendiente').equals(1).toArray()).filter((r) => r.origen === 'oficial');
    if (attempts.length) {
      await this.remote.pushAttempts(attempts.map(toRemoteAttempt));
      await database.transaction('rw', database.intentos, async () => {
        for (const a of attempts) await database.intentos.update(a.id, { pendiente: 0 });
      });
    }
    if (reports.length) {
      await this.remote.pushReports(reports.map(toRemoteReport));
      await database.transaction('rw', database.reportes, async () => {
        for (const r of reports) await database.reportes.update(r.id, { pendiente: 0 });
      });
    }
    let cursor = (await database.estado.get(cursorKey(this.userId)))?.value as SyncCursor | undefined;
    // Each page and its cursor commit atomically: retry cannot skip uncommitted rows.
    for (;;) {
      const rows = await this.remote.pullAttempts(cursor);
      if (!rows.length) break;
      rows.sort((a, b) => a.recibido_en.localeCompare(b.recibido_en) || a.id.localeCompare(b.id));
      const last = rows.at(-1)!;
      const next = { receivedAt: last.recibido_en, id: last.id };
      if (cursor && (next.receivedAt < cursor.receivedAt || (next.receivedAt === cursor.receivedAt && next.id <= cursor.id))) {
        throw new Error('El servidor no avanzó el cursor.');
      }
      await database.transaction('rw', database.intentos, database.estado, async () => {
        for (const row of rows) {
          // The same UUID is the same immutable event. Preserve existing payload.
          if (!await database.intentos.get(row.id)) await database.intentos.add(fromRemoteAttempt(row));
          const action = decodeExamAction(row.pregunta_id);
          if (action?.type === 'simulacro_iniciado' && row.simulacro_id) {
            await database.estado.put({ key: `simulacro_iniciado:${row.simulacro_id}`, value: { year: action.year, startedAt: row.fecha } });
          }
        }
        await database.estado.put({ key: cursorKey(this.userId), value: next });
      });
      cursor = next;
    }
  }
}
