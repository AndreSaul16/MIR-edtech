import { apiFetch, ApiError } from '@/lib/api/client';
import { getDb, type MutationType, type QueuedMutation } from '@/lib/offline/db';
import { reviewResultSchema } from '@/lib/schemas/study';
import { answerFeedbackSchema } from '@/lib/schemas/exam';
import { z } from 'zod';

const MAX_ATTEMPTS = 5;

/** Genera un Idempotency-Key. Usa crypto.randomUUID cuando está disponible. */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

interface EnqueueInput {
  type: MutationType;
  endpoint: string;
  idempotency_key: string;
  client_ts: string;
  payload: Record<string, unknown>;
}

/** Encola una mutación para replay posterior. */
export async function enqueueMutation(input: EnqueueInput): Promise<void> {
  const db = getDb();
  await db.mutations.add({
    ...input,
    synced: 0,
    attempts: 0,
  });
}

/** Nº de mutaciones pendientes de sincronizar. */
export async function pendingCount(): Promise<number> {
  const db = getDb();
  return db.mutations.where('synced').equals(0).count();
}

/** Schema tolerante: aceptamos cualquier respuesta 2xx conocida. */
const genericAckSchema = z.union([
  reviewResultSchema,
  answerFeedbackSchema,
  z.looseObject({}),
]);

/**
 * Reproduce las mutaciones pendientes en orden por client_ts.
 * Idempotente: reenvía el mismo Idempotency-Key => el backend garantiza el mismo resultado.
 * Devuelve el nº de mutaciones sincronizadas con éxito.
 */
export async function replayQueue(): Promise<number> {
  const db = getDb();
  const pending = await db.mutations
    .where('synced')
    .equals(0)
    .sortBy('client_ts');

  let synced = 0;
  for (const mutation of pending) {
    try {
      await apiFetch(mutation.endpoint, genericAckSchema, {
        method: 'POST',
        body: mutation.payload,
        idempotencyKey: mutation.idempotency_key,
      });
      if (mutation.id !== undefined) {
        await db.mutations.update(mutation.id, { synced: 1 });
      }
      synced += 1;
    } catch (error) {
      // Si seguimos offline (503), abortamos el replay y reintentaremos al reconectar.
      if (error instanceof ApiError && error.offline) {
        break;
      }
      // Error del servidor recuperable: incrementamos intentos; descartamos tras MAX_ATTEMPTS.
      if (mutation.id !== undefined) {
        const attempts = mutation.attempts + 1;
        if (attempts >= MAX_ATTEMPTS) {
          await db.mutations.update(mutation.id, { synced: 1, attempts });
        } else {
          await db.mutations.update(mutation.id, { attempts });
        }
      }
    }
  }
  return synced;
}

/** Purga mutaciones ya sincronizadas (housekeeping). */
export async function purgeSynced(): Promise<void> {
  const db = getDb();
  await db.mutations.where('synced').equals(1).delete();
}

export type { QueuedMutation };
