import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MirDatabase, type StoredAttempt, type StoredReport } from '../db';
import { deriveExam, encodeExamAction } from '../lib/simulacro';
import { cursorKey, fromRemoteAttempt, SyncEngine, toRemoteAttempt, toRemoteReport, type ReceivedAttempt, type RemoteAttempt, type RemoteReport, type SyncCursor, type SyncRemote } from './engine';

class FakeRemote implements SyncRemote {
  attempts = new Map<string, ReceivedAttempt>();
  reports = new Map<string, RemoteReport>();
  failPush = false;
  failPull = false;
  // All rows share a timestamp to exercise ties and pagination.
  timestamp = '2026-11-07T12:00:00.000001+00:00';
  pageSize = 2;
  async pushAttempts(rows: RemoteAttempt[]) {
    if (this.failPush) throw new Error('offline');
    rows.forEach((row) => { if (!this.attempts.has(row.id)) this.attempts.set(row.id, { ...row, recibido_en: this.timestamp }); });
  }
  async pushReports(rows: RemoteReport[]) {
    if (this.failPush) throw new Error('offline');
    rows.forEach((row) => { if (!this.reports.has(row.id)) this.reports.set(row.id, row); });
  }
  async pullAttempts(cursor?: SyncCursor) {
    if (this.failPull) throw new Error('offline');
    return [...this.attempts.values()].sort((a, b) => a.recibido_en.localeCompare(b.recibido_en) || a.id.localeCompare(b.id))
      .filter((row) => !cursor || row.recibido_en > cursor.receivedAt || (row.recibido_en === cursor.receivedAt && row.id > cursor.id)).slice(0, this.pageSize);
  }
}
const localAttempt = (id: string, extra: Partial<StoredAttempt> = {}): StoredAttempt => ({ id, preguntaId: '2026-001', fecha: '2026-11-07T10:00:00.000Z', elegida: 2, seguridad: 'dudo', ms: 150, modo: 'practica', pendiente: 1, origen: 'oficial', ...extra });
const report: StoredReport = { id: 'report', preguntaId: '2026-001', texto: '', creadoEn: '2026-11-07T11:00:00Z', origen: 'oficial', pendiente: 1 };
let one: MirDatabase;
let two: MirDatabase;
let remote: FakeRemote;
beforeEach(() => { one = new MirDatabase(crypto.randomUUID()); two = new MirDatabase(crypto.randomUUID()); remote = new FakeRemote(); });
afterEach(async () => { await one.delete(); await two.delete(); vi.restoreAllMocks(); });

describe('sync with an in-memory remote', () => {
  it('merges two offline phones without replacing immutable answers; replay is identical', async () => {
    const marker = localAttempt('a-start', { preguntaId: encodeExamAction({ type: 'simulacro_iniciado', year: 2026 }), modo: 'simulacro', simulacroId: 'exam', ms: 0, elegida: null });
    await one.intentos.bulkAdd([marker, localAttempt('b-one', { modo: 'simulacro', simulacroId: 'exam', fecha: '2026-11-07T10:01:00.000Z' })]);
    await two.intentos.add(localAttempt('c-two', { modo: 'simulacro', simulacroId: 'exam', fecha: '2026-11-07T10:02:00.000Z', elegida: 3 }));
    const a = new SyncEngine(one, remote, 'user'); const b = new SyncEngine(two, remote, 'user');
    await a.sync(); await b.sync(); await a.sync();
    expect(await one.intentos.count()).toBe(3);
    expect(await two.intentos.count()).toBe(3);
    expect(deriveExam(await one.intentos.toArray(), 'exam', Date.parse('2026-11-07T10:03:00Z'))).toEqual(deriveExam(await two.intentos.toArray(), 'exam', Date.parse('2026-11-07T10:03:00Z')));
    expect((await two.estado.get('simulacro_iniciado:exam'))?.value).toMatchObject({ year: 2026 });
  });
  it('is idempotent, excludes demo attempts/reports, maps contract fields and preserves server timestamps', async () => {
    await one.intentos.bulkAdd([localAttempt('a'), localAttempt('demo', { origen: 'demo' })]);
    await one.reportes.bulkAdd([report, { ...report, id: 'demo-report', origen: 'demo' }]);
    const engine = new SyncEngine(one, remote, 'user');
    await engine.sync(); const received = remote.attempts.get('a')!.recibido_en; await engine.sync();
    expect(remote.attempts.size).toBe(1); expect(remote.reports.size).toBe(1);
    expect(remote.attempts.get('a')!.recibido_en).toBe(received);
    expect(await one.intentos.get('a')).toEqual(localAttempt('a', { pendiente: 0 }));
    expect((await one.reportes.get('report'))?.pendiente).toBe(0);
    expect((await one.intentos.get('demo'))?.pendiente).toBe(1);
    expect(toRemoteAttempt(localAttempt('a', { simulacroId: 'sim' }))).toMatchObject({ pregunta_id: '2026-001', simulacro_id: 'sim' });
    expect(toRemoteReport(report)).toEqual({ id: 'report', pregunta_id: '2026-001', texto: '', creado_en: report.creadoEn });
    expect(fromRemoteAttempt({ ...toRemoteAttempt(localAttempt('a')), recibido_en: received })).toEqual(localAttempt('a', { pendiente: 0 }));
  });
  it('retries failed pushes without clearing pending data or advancing the cursor', async () => {
    await one.intentos.add(localAttempt('a')); await one.reportes.add(report);
    const engine = new SyncEngine(one, remote, 'user'); remote.failPush = true;
    await expect(engine.sync()).rejects.toThrow('offline');
    expect((await one.intentos.get('a'))?.pendiente).toBe(1);
    expect(await one.estado.get(cursorKey('user'))).toBeUndefined();
    remote.failPush = false; await engine.sync();
    expect((await one.intentos.get('a'))?.pendiente).toBe(0);
    expect(remote.reports.size).toBe(1);
  });
  it('recovers after upload succeeds but pull fails, without resending acknowledged rows', async () => {
    await one.intentos.add(localAttempt('a'));
    const engine = new SyncEngine(one, remote, 'user'); remote.failPull = true;
    await expect(engine.sync()).rejects.toThrow('offline');
    expect((await one.intentos.get('a'))?.pendiente).toBe(0);
    expect(await one.estado.get(cursorKey('user'))).toBeUndefined();
    remote.failPull = false; await engine.sync();
    expect((await one.estado.get(cursorKey('user')))?.value).toEqual({ receivedAt: remote.timestamp, id: 'a' });
  });
  it('advances across equal-timestamp pages, then downloads only later records', async () => {
    await remote.pushAttempts(['a', 'b', 'c', 'd', 'e'].map((id) => toRemoteAttempt(localAttempt(id))));
    const engine = new SyncEngine(one, remote, 'user');
    await engine.sync(); expect(await one.intentos.count()).toBe(5);
    expect((await one.estado.get(cursorKey('user')))?.value).toEqual({ receivedAt: remote.timestamp, id: 'e' });
    remote.timestamp = '2026-11-07T12:01:00.000001+00:00';
    await remote.pushAttempts([toRemoteAttempt(localAttempt('f'))]); await engine.sync();
    expect(await one.intentos.count()).toBe(6);
    expect((await one.estado.get(cursorKey('user')))?.value).toEqual({ receivedAt: remote.timestamp, id: 'f' });
  });
  it('rolls back downloaded rows and cursor together on storage failure', async () => {
    await remote.pushAttempts([toRemoteAttempt(localAttempt('a'))]);
    const engine = new SyncEngine(one, remote, 'user');
    vi.spyOn(one.estado, 'put').mockRejectedValueOnce(new Error('disk full'));
    await expect(engine.sync()).rejects.toThrow('disk full');
    expect(await one.intentos.count()).toBe(0); expect(await one.estado.get(cursorKey('user'))).toBeUndefined();
    await engine.sync(); expect(await one.intentos.count()).toBe(1);
  });
  it('serializes concurrent sync requests', async () => {
    const engine = new SyncEngine(one, remote, 'user');
    const spy = vi.spyOn(remote, 'pullAttempts');
    const first = engine.sync(); const second = engine.sync();
    expect(first).toBe(second); await Promise.all([first, second]); expect(spy).toHaveBeenCalledTimes(2);
  });
});

it('retries a lost acknowledgement after the server already inserted the event', async () => {
  await one.intentos.add(localAttempt('a'));
  const push = remote.pushAttempts.bind(remote);
  vi.spyOn(remote, 'pushAttempts').mockImplementationOnce(async (rows) => { await push(rows); throw new Error('connection lost after insert'); });
  const engine = new SyncEngine(one, remote, 'user');
  await expect(engine.sync()).rejects.toThrow('connection lost');
  expect((await one.intentos.get('a'))?.pendiente).toBe(1);
  const received = remote.attempts.get('a')!.recibido_en;
  remote.timestamp = '2026-11-07T12:02:00.000001+00:00';
  await engine.sync();
  expect(remote.attempts.size).toBe(1);
  expect(remote.attempts.get('a')!.recibido_en).toBe(received);
  expect((await one.intentos.get('a'))?.pendiente).toBe(0);
});
