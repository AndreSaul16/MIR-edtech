import { z } from 'zod';

/** Semáforo de fatiga (ADR fatiga adaptativa). */
export const fatigueLevelSchema = z.enum(['green', 'amber', 'red']);
export type FatigueLevel = z.infer<typeof fatigueLevelSchema>;

/** Rating FSRS: 1=Again, 2=Hard, 3=Good, 4=Easy. */
export const fsrsRatingSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);
export type FsrsRating = z.infer<typeof fsrsRatingSchema>;

/** Tarjeta de repaso pendiente. */
export const reviewCardSchema = z.object({
  item_id: z.uuid(),
  card_id: z.uuid(),
  front: z.string().min(1),
  back: z.string().min(1),
  specialty: z.string().optional(),
  tags: z.array(z.string()).default([]),
  /** Estado FSRS actual (opcional, informativo). */
  state: z.enum(['new', 'learning', 'review', 'relearning']).optional(),
  due: z.iso.datetime().optional(),
});
export type ReviewCard = z.infer<typeof reviewCardSchema>;

/** Plan diario devuelto por study-svc. */
export const dailyPlanSchema = z.object({
  date: z.iso.date(),
  fatigue_level: fatigueLevelSchema,
  /** Repasos FSRS vencidos. */
  due_reviews: z.array(reviewCardSchema),
  /** Tarjetas nuevas asignadas para hoy. */
  new_cards: z.array(reviewCardSchema),
  reviews_count: z.number().int().nonnegative(),
  new_count: z.number().int().nonnegative(),
  /** Minutos estimados de la sesión. */
  estimated_minutes: z.number().int().nonnegative(),
});
export type DailyPlan = z.infer<typeof dailyPlanSchema>;

/** Mutación de repaso que se encola offline. */
export const reviewMutationSchema = z.object({
  idempotency_key: z.uuid(),
  card_id: z.uuid(),
  item_id: z.uuid(),
  rating: fsrsRatingSchema,
  /** Milisegundos de latencia de respuesta (señal de fatiga). */
  elapsed_ms: z.number().int().nonnegative(),
  /** Timestamp cliente ISO-8601 — ordena el replay. */
  client_ts: z.iso.datetime(),
});
export type ReviewMutation = z.infer<typeof reviewMutationSchema>;

/** Respuesta del servidor al procesar un repaso (idempotente). */
export const reviewResultSchema = z.object({
  card_id: z.uuid(),
  next_due: z.iso.datetime(),
  state: z.enum(['new', 'learning', 'review', 'relearning']),
  stability: z.number().optional(),
});
export type ReviewResult = z.infer<typeof reviewResultSchema>;
