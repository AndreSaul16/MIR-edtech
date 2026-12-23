import { z } from 'zod';

/**
 * Analítica de progreso (analytics-svc). Endpoints reales:
 * GET /analytics/dashboard, GET /analytics/weekly-report, GET /me/evolution.
 * GET /knowledge-map vive en dkt-svc pero se consume desde este dominio (mapa DKT).
 */

/** Nivel de intensidad de actividad diaria (heatmap estilo GitHub contributions). */
export const activityLevelSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);
export type ActivityLevel = z.infer<typeof activityLevelSchema>;

export const activityDaySchema = z.object({
  date: z.iso.date(),
  minutes: z.number().nonnegative(),
  level: activityLevelSchema,
});
export type ActivityDay = z.infer<typeof activityDaySchema>;

/** Punto de tendencia de p_mastery (DKT/BKT) por especialidad a lo largo del tiempo. */
export const masteryTrendPointSchema = z.object({
  date: z.iso.date(),
  specialty: z.string().min(1),
  p_mastery: z.number().min(0).max(1),
});
export type MasteryTrendPoint = z.infer<typeof masteryTrendPointSchema>;

/** Distribución de tiempo de estudio por especialidad (RF-81). */
export const specialtyTimeSchema = z.object({
  specialty: z.string().min(1),
  minutes: z.number().nonnegative(),
  pct: z.number().min(0).max(1),
});
export type SpecialtyTime = z.infer<typeof specialtyTimeSchema>;

/** Predicción de nota MIR estimada con intervalo de confianza (RF-80). */
export const mirPredictionSchema = z.object({
  estimated_score: z.number(),
  lower_bound: z.number(),
  upper_bound: z.number(),
  max_score: z.number().positive().default(200),
  theta: z.number(),
  message: z.string().min(1),
});
export type MirPrediction = z.infer<typeof mirPredictionSchema>;

/** Dashboard de evolución (RF-79, RF-81, RF-82). */
export const analyticsDashboardSchema = z.object({
  study_time_total_minutes: z.number().nonnegative(),
  study_time_week_minutes: z.number().nonnegative(),
  study_time_month_minutes: z.number().nonnegative(),
  accuracy_rate: z.number().min(0).max(1),
  retention_rate: z.number().min(0).max(1),
  avg_response_time_ms: z.number().nonnegative(),
  heatmap: z.array(activityDaySchema).default([]),
  mastery_trend: z.array(masteryTrendPointSchema).default([]),
  specialty_time: z.array(specialtyTimeSchema).default([]),
  prediction: mirPredictionSchema,
});
export type AnalyticsDashboard = z.infer<typeof analyticsDashboardSchema>;

/** Mejora por especialidad respecto a la semana anterior. */
export const weeklySpecialtyDeltaSchema = z.object({
  specialty: z.string().min(1),
  delta_p_mastery: z.number(),
});
export type WeeklySpecialtyDelta = z.infer<typeof weeklySpecialtyDeltaSchema>;

/** Reporte semanal automático: delta vs semana anterior, sin comparación con cohorte (RF-83). */
export const weeklyReportSchema = z.object({
  week_start: z.iso.date(),
  week_end: z.iso.date(),
  study_time_minutes: z.number().nonnegative(),
  study_time_delta_minutes: z.number(),
  accuracy_rate: z.number().min(0).max(1),
  accuracy_delta: z.number(),
  cards_reviewed: z.number().int().nonnegative(),
  cards_reviewed_delta: z.number().int(),
  specialties_improved: z.array(weeklySpecialtyDeltaSchema).default([]),
  highlights: z.array(z.string()).default([]),
});
export type WeeklyReport = z.infer<typeof weeklyReportSchema>;

/** Snapshot de evolución para "Tu viaje MIR" (GET /me/evolution, user_evolution_snapshots). */
export const evolutionSnapshotSchema = z.object({
  date: z.iso.date(),
  theta: z.number().nullable(),
  avg_p_mastery: z.number().min(0).max(1),
  xp_total: z.number().int().nonnegative(),
  milestone: z.string().nullable(),
});
export type EvolutionSnapshot = z.infer<typeof evolutionSnapshotSchema>;

export const evolutionTimelineSchema = z.array(evolutionSnapshotSchema);
export type EvolutionTimelineData = z.infer<typeof evolutionTimelineSchema>;

/** Estado de conocimiento por especialidad (ADR-008: BKT v1 → dkt-neural-v1). */
export const knowledgeStateStatusSchema = z.enum(['insufficient_data', 'tracking']);
export type KnowledgeStateStatus = z.infer<typeof knowledgeStateStatusSchema>;

export const specialtyMasterySchema = z.object({
  specialty_id: z.uuid(),
  specialty: z.string().min(1),
  p_mastery: z.number().min(0).max(1),
  observations: z.number().int().nonnegative(),
  status: knowledgeStateStatusSchema,
  trend: z.number(),
});
export type SpecialtyMastery = z.infer<typeof specialtyMasterySchema>;

export const knowledgeMapSchema = z.array(specialtyMasterySchema);
export type KnowledgeMap = z.infer<typeof knowledgeMapSchema>;
