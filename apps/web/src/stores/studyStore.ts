import { create } from 'zustand';
import { apiFetch, ApiError } from '@/lib/api/client';
import {
  dailyPlanSchema,
  reviewResultSchema,
  type DailyPlan,
  type FatigueLevel,
  type FsrsRating,
} from '@/lib/schemas/study';
import { getDb } from '@/lib/offline/db';
import {
  enqueueMutation,
  newIdempotencyKey,
  pendingCount,
  replayQueue,
} from '@/lib/offline/syncQueue';

export interface ReviewSubmission {
  card_id: string;
  item_id: string;
  rating: FsrsRating;
  elapsed_ms: number;
}

interface StudyStore {
  dailyPlan: DailyPlan | null;
  loading: boolean;
  error: string | null;
  isOnline: boolean;
  fatigueLevel: FatigueLevel;
  /** Nº de mutaciones pendientes en la cola offline. */
  offlineQueue: number;

  setOnline: (online: boolean) => void;
  fetchToday: () => Promise<void>;
  submitReview: (submission: ReviewSubmission) => Promise<void>;
  syncOffline: () => Promise<void>;
  refreshQueueCount: () => Promise<void>;
}

export const useStudyStore = create<StudyStore>((set, get) => ({
  dailyPlan: null,
  loading: false,
  error: null,
  isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
  fatigueLevel: 'green',
  offlineQueue: 0,

  setOnline: (online) => {
    set({ isOnline: online });
    if (online) {
      // Al reconectar, replay automático.
      void get().syncOffline();
    }
  },

  fetchToday: async () => {
    set({ loading: true, error: null });
    try {
      const plan = await apiFetch('study/today', dailyPlanSchema);
      set({ dailyPlan: plan, fatigueLevel: plan.fatigue_level, loading: false });
      // Cachea el plan para lectura offline.
      try {
        await getDb().cachedPlan.put({
          date: plan.date,
          plan,
          cached_at: new Date().toISOString(),
        });
      } catch {
        // IndexedDB puede fallar (modo privado); no es crítico.
      }
    } catch (error) {
      // Sin conexión: intentamos servir el plan cacheado.
      if (error instanceof ApiError && error.offline) {
        try {
          const cached = await getDb().cachedPlan.orderBy('cached_at').last();
          if (cached) {
            set({
              dailyPlan: cached.plan,
              fatigueLevel: cached.plan.fatigue_level,
              isOnline: false,
              loading: false,
            });
            return;
          }
        } catch {
          // sin caché disponible
        }
      }
      const message = error instanceof ApiError ? error.message : 'Error al cargar el plan';
      set({ error: message, loading: false });
    }
  },

  submitReview: async ({ card_id, item_id, rating, elapsed_ms }) => {
    const client_ts = new Date().toISOString();
    const idempotency_key = newIdempotencyKey();
    const payload = { idempotency_key, card_id, item_id, rating, elapsed_ms, client_ts };

    // Actualización optimista: retiramos la tarjeta del plan local.
    const plan = get().dailyPlan;
    if (plan) {
      set({
        dailyPlan: {
          ...plan,
          due_reviews: plan.due_reviews.filter((c) => c.card_id !== card_id),
          new_cards: plan.new_cards.filter((c) => c.card_id !== card_id),
        },
      });
    }

    if (!get().isOnline) {
      await enqueueMutation({
        type: 'review',
        endpoint: 'study/review',
        idempotency_key,
        client_ts,
        payload,
      });
      await get().refreshQueueCount();
      return;
    }

    try {
      await apiFetch('study/review', reviewResultSchema, {
        method: 'POST',
        body: payload,
        idempotencyKey: idempotency_key,
      });
    } catch (error) {
      // Si perdimos la conexión durante el envío, encolamos.
      if (error instanceof ApiError && error.offline) {
        set({ isOnline: false });
        await enqueueMutation({
          type: 'review',
          endpoint: 'study/review',
          idempotency_key,
          client_ts,
          payload,
        });
        await get().refreshQueueCount();
        return;
      }
      throw error;
    }
  },

  syncOffline: async () => {
    if (!get().isOnline) return;
    await replayQueue();
    await get().refreshQueueCount();
    // Refresca el plan tras sincronizar para reflejar el estado del servidor.
    await get().fetchToday();
  },

  refreshQueueCount: async () => {
    try {
      set({ offlineQueue: await pendingCount() });
    } catch {
      // IndexedDB no disponible
    }
  },
}));
