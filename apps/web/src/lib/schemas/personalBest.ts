import { z } from 'zod';

/** Tendencia de auto-comparación (ADR-010). */
export const trendSchema = z.enum(['improving', 'stable', 'declining']);
export type Trend = z.infer<typeof trendSchema>;

/**
 * Panel de récord personal / auto-comparación.
 * Compara al usuario con su yo del pasado — NUNCA con otros usuarios.
 */
export const personalBestSchema = z.object({
  /** Accuracy (0-1) de la última semana. */
  accuracy_last_week: z.number().min(0).max(1),
  /** Accuracy (0-1) histórica media. */
  accuracy_historical: z.number().min(0).max(1),
  trend: trendSchema,
  /** Racha actual (días). */
  current_streak: z.number().int().nonnegative(),
  /** Récord de racha (días). */
  longest_streak: z.number().int().nonnegative(),
  /** Mejor semana en horas de estudio. */
  best_week_hours: z.number().nonnegative(),
  /** Mejor theta de simulacro alcanzado. */
  best_simulacro_theta: z.number().nullable(),
  /** Hitos recientes de auto-mejora. */
  milestones: z
    .array(
      z.object({
        date: z.iso.date(),
        type: z.enum([
          'streak_record',
          'mastery_threshold',
          'theta_milestone',
          'accuracy_record',
        ]),
        label: z.string(),
        previous_best: z.number().optional(),
      }),
    )
    .default([]),
});
export type PersonalBest = z.infer<typeof personalBestSchema>;
