import Dexie, { type EntityTable } from 'dexie';
import type { DailyPlan, ReviewCard } from '@/lib/schemas/study';

/** Tipo de mutación encolada. */
export type MutationType = 'review' | 'answer' | 'fatigue_signal';

/** Fila de la cola de mutaciones offline. */
export interface QueuedMutation {
  /** PK autoincremental. */
  id?: number;
  idempotency_key: string;
  client_ts: string;
  type: MutationType;
  /** Payload serializable (el body que se enviará al backend). */
  payload: Record<string, unknown>;
  /** Ruta del proxy destino, e.g. "study/review". */
  endpoint: string;
  /** 0 = pendiente, 1 = sincronizado (Dexie no indexa booleanos). */
  synced: 0 | 1;
  /** Nº de intentos de replay fallidos. */
  attempts: number;
}

/** Plan diario cacheado por fecha. */
export interface CachedPlan {
  date: string;
  plan: DailyPlan;
  cached_at: string;
}

/** Item/tarjeta cacheada para estudio offline. */
export interface CachedItem {
  item_id: string;
  card: ReviewCard;
  updated_at: string;
}

/**
 * IndexedDB (Dexie) para offline-first.
 * mutations: cola de escrituras idempotentes ordenadas por client_ts.
 * cachedPlan / cachedItems: lectura offline del plan diario y sus tarjetas.
 */
export class MirDatabase extends Dexie {
  mutations!: EntityTable<QueuedMutation, 'id'>;
  cachedPlan!: EntityTable<CachedPlan, 'date'>;
  cachedItems!: EntityTable<CachedItem, 'item_id'>;

  constructor() {
    super('mir-edtech');
    this.version(1).stores({
      mutations: '++id, idempotency_key, client_ts, type, synced',
      cachedPlan: 'date, cached_at',
      cachedItems: 'item_id, updated_at',
    });
  }
}

/** Singleton — solo en navegador (IndexedDB no existe en SSR). */
let dbInstance: MirDatabase | null = null;

export function getDb(): MirDatabase {
  if (typeof window === 'undefined') {
    throw new Error('getDb() solo puede usarse en el cliente (IndexedDB no existe en SSR).');
  }
  dbInstance ??= new MirDatabase();
  return dbInstance;
}
