import { beforeEach, describe, expect, it, vi } from 'vitest';
import Dexie from 'dexie';
import { encodeExamAction } from './lib/simulacro';
import { db, draftKey, getState, MirDatabase, saveAttempt, setState } from './db';
import type { Intento } from './types';

beforeEach(async () => { await db.intentos.clear(); await db.estado.clear(); });

const answer: Omit<Intento, 'id' | 'fecha'> = {
  preguntaId: '2026-001', elegida: 2, seguridad: 'dudo', ms: 1234.7, modo: 'practica',
};

describe('local immutable events', () => {
  it('generates a UUID, ISO date, integer elapsed milliseconds, and indexed pending metadata', async () => {
    const attempt = await saveAttempt(answer, 'oficial');
    expect(attempt.id).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
    expect(new Date(attempt.fecha).toISOString()).toBe(attempt.fecha);
    expect(attempt).toMatchObject({ ms: 1235, pendiente: 1, origen: 'oficial', seguridad: 'dudo', elegida: 2 });
    expect(await db.intentos.where('pendiente').equals(1).count()).toBe(1);
    expect(await db.intentos.get(attempt.id)).toEqual(attempt);
  });

  it('keeps repeated answers as separate events instead of overwriting history', async () => {
    const first = await saveAttempt(answer, 'demo');
    const second = await saveAttempt({ ...answer, elegida: 1 }, 'demo');
    expect(first.id).not.toBe(second.id);
    expect(await db.intentos.count()).toBe(2);
    expect((await db.intentos.get(first.id))?.elegida).toBe(2);
  });

  it('atomically saves resume state and clears only the submitted source/mode draft', async () => {
    const draft = draftKey('demo', answer.preguntaId, answer.modo);
    await setState(draft, { elegida: 2 });
    await setState(draftKey('oficial', answer.preguntaId, answer.modo), { elegida: 4 });
    await saveAttempt(answer, 'demo');
    expect(await getState(draft)).toBeUndefined();
    expect(await getState('lastQuestion:demo')).toBe(answer.preguntaId);
    expect(await getState(draftKey('oficial', answer.preguntaId, answer.modo))).toEqual({ elegida: 4 });
  });

  it('records blank answers, review mode and optional mock-exam ID', async () => {
    const blank = await saveAttempt({ ...answer, elegida: null, modo: 'repaso', ms: -10 }, 'demo');
    expect(blank).toMatchObject({ elegida: null, modo: 'repaso', ms: 0 });
    const exam = await saveAttempt({ ...answer, modo: 'simulacro', simulacroId: 'exam-1' }, 'oficial');
    expect(exam.simulacroId).toBe('exam-1');
  });

  it('rolls back the event if updating resume state fails, preserving the draft for retry', async () => {
    const key = draftKey('demo', answer.preguntaId, answer.modo);
    await setState(key, { elegida: 2 });
    vi.spyOn(db.estado, 'put').mockRejectedValueOnce(new Error('Storage failure'));
    await expect(saveAttempt(answer, 'demo')).rejects.toThrow('Storage failure');
    expect(await db.intentos.count()).toBe(0);
    expect(await getState(key)).toEqual({ elegida: 2 });
    expect(await getState('lastQuestion:demo')).toBeUndefined();
  });

  it('persists key/value state across database close/open', async () => {
    await setState('syncCursor', '2026-11-07T12:00:00Z');
    db.close();
    await db.open();
    expect(await getState('syncCursor')).toBe('2026-11-07T12:00:00Z');
  });
});

it('upgrades existing v1 data without losing attempts or resume state', async () => {
  const name = crypto.randomUUID();
  const old = new Dexie(name);
  old.version(1).stores({ intentos: 'id, pendiente, preguntaId, fecha, origen', estado: 'key' });
  await old.table('intentos').add({ ...answer, id: 'legacy', fecha: new Date().toISOString(), origen: 'oficial', pendiente: 1 });
  await old.table('estado').put({ key: 'lastQuestion:oficial', value: answer.preguntaId });
  old.close();
  const upgraded = new MirDatabase(name);
  try {
    expect((await upgraded.intentos.get('legacy'))?.elegida).toBe(answer.elegida);
    expect((await upgraded.estado.get('lastQuestion:oficial'))?.value).toBe(answer.preguntaId);
    expect(await upgraded.reportes.count()).toBe(0);
    expect(upgraded.intentos.schema.indexes.some((index) => index.name === 'simulacroId')).toBe(true);
  } finally { await upgraded.delete(); }
});

it('rejects answers in a paused or finished exam, retaining its immutable history', async () => {
  const control = (type: 'simulacro_iniciado' | 'pause' | 'finish') => saveAttempt({ ...answer, modo: 'simulacro', simulacroId: 'exam', preguntaId: encodeExamAction(type === 'simulacro_iniciado' ? { type, year: 2026 } : { type }), elegida: null, ms: 0 }, 'oficial');
  await control('simulacro_iniciado'); await control('pause');
  await expect(saveAttempt({ ...answer, modo: 'simulacro', simulacroId: 'exam' }, 'oficial')).rejects.toThrow('pausa');
  await control('finish');
  await expect(saveAttempt({ ...answer, modo: 'simulacro', simulacroId: 'exam' }, 'oficial')).rejects.toThrow('terminado');
  expect(await db.intentos.count()).toBe(3);
});
