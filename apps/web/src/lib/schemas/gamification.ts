import { z } from 'zod';

/**
 * Gamificación social positiva (gamification-svc, RF-37 a RF-44).
 * Endpoints reales: GET /me/badges, GET /me/streak.
 * GET /me/xp y GET /me/records se asumen por analogía (misma familia `/me/*`
 * y tablas documentadas en sdd-design.md: user_xp, xp_log, user_records) —
 * no aparecen listados explícitamente; ver `pending` en el reporte del agente.
 */

export const badgeCategorySchema = z.enum(['constancy', 'mastery', 'community', 'simulacro']);
export type BadgeCategory = z.infer<typeof badgeCategorySchema>;

/** Badge/logro (RF-37): constancia, dominio de especialidad, ayuda a comunidad, hitos de simulacro. */
export const badgeSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  category: badgeCategorySchema,
  earned: z.boolean(),
  earned_at: z.iso.datetime().nullable(),
  /** Progreso hacia el badge si aún no se ha conseguido (0-1). */
  progress: z.number().min(0).max(1).optional(),
});
export type Badge = z.infer<typeof badgeSchema>;

export const badgeListSchema = z.array(badgeSchema);

/** Streak diaria con freeze (RF-38): 1 freeze/día, automático si fatiga=red. */
export const streakSchema = z.object({
  current_days: z.number().int().nonnegative(),
  longest_days: z.number().int().nonnegative(),
  freeze_available: z.boolean(),
  freeze_auto_applied: z.boolean(),
  last_active_date: z.iso.date().nullable(),
});
export type Streak = z.infer<typeof streakSchema>;

export const xpGainSchema = z.object({
  amount: z.number().int(),
  reason: z.string().min(1),
  date: z.iso.datetime(),
});
export type XpGain = z.infer<typeof xpGainSchema>;

/** XP y nivel (RF-41, RF-42): 10/tarjeta, 5/repaso, 50/simulacro, 15/respuesta aceptada, 100/ítem validado. */
export const xpSchema = z.object({
  total_xp: z.number().int().nonnegative(),
  level: z.number().int().positive(),
  xp_into_level: z.number().int().nonnegative(),
  xp_for_next_level: z.number().int().positive(),
  recent_gains: z.array(xpGainSchema).default([]),
});
export type Xp = z.infer<typeof xpSchema>;

export const recordTypeSchema = z.enum([
  'streak_record',
  'best_week_hours',
  'theta_milestone',
  'accuracy_record',
  'xp_milestone',
]);
export type RecordType = z.infer<typeof recordTypeSchema>;

/** Récord personal (auto-comparación, ADR-010, tabla user_records). */
export const personalRecordSchema = z.object({
  id: z.uuid(),
  type: recordTypeSchema,
  label: z.string().min(1),
  value: z.number(),
  previous_best: z.number().nullable(),
  achieved_at: z.iso.datetime(),
});
export type PersonalRecord = z.infer<typeof personalRecordSchema>;

export const personalRecordListSchema = z.array(personalRecordSchema);
