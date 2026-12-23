import { z } from 'zod';

/**
 * Simulacro CAT/IRT 4PL (cat-svc). Estimación θ (EAP) con selección de ítem por
 * Máxima Información de Fisher + randomesque-5. Parada: SE(θ) ≤ 0.30 o 40 ítems.
 */

/** Opción de un ítem CAT (sin revelar cuál es correcta durante la sesión). */
export const catOptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
});
export type CatOption = z.infer<typeof catOptionSchema>;

/** Ítem administrado en la sesión CAT en curso. */
export const catItemSchema = z.object({
  item_id: z.uuid(),
  specialty: z.string().optional(),
  stem: z.string().min(1),
  options: z.array(catOptionSchema).min(2).max(5),
});
export type CatItem = z.infer<typeof catItemSchema>;

/** Cuota de contenido por especialidad para el content balancing (opcional al iniciar). */
export const contentQuotaSchema = z.record(z.string(), z.number().min(0).max(1));
export type ContentQuota = z.infer<typeof contentQuotaSchema>;

/** Respuesta a POST /simulacro/start. */
export const simulacroStartResponseSchema = z.object({
  simulacro_id: z.uuid(),
  item: catItemSchema.nullable(),
  theta: z.number(),
  se: z.number().nonnegative(),
  item_count: z.number().int().nonnegative(),
  min_items: z.number().int().positive().default(10),
  max_items: z.number().int().positive().default(40),
  se_threshold: z.number().positive().default(0.3),
});
export type SimulacroStartResponse = z.infer<typeof simulacroStartResponseSchema>;

/** Respuesta a POST /simulacro/{id}/answer. */
export const simulacroAnswerResponseSchema = z.object({
  theta: z.number(),
  se: z.number().nonnegative(),
  item_count: z.number().int().nonnegative(),
  stop: z.boolean(),
  next_item: catItemSchema.nullable(),
});
export type SimulacroAnswerResponse = z.infer<typeof simulacroAnswerResponseSchema>;

/** Desglose de rendimiento por especialidad en el resultado final. */
export const specialtyBreakdownSchema = z.object({
  specialty: z.string(),
  item_count: z.number().int().nonnegative(),
  theta: z.number().optional(),
});
export type SpecialtyBreakdown = z.infer<typeof specialtyBreakdownSchema>;

/** Resultado final: θ con intervalo de confianza al 95%, no nota cruda (RF cat-svc). */
export const simulacroResultSchema = z.object({
  simulacro_id: z.uuid(),
  status: z.enum(['in_progress', 'completed', 'abandoned']),
  theta: z.number(),
  se: z.number().nonnegative(),
  ci95: z.object({
    lower: z.number(),
    upper: z.number(),
  }),
  confidence_band: z.string().min(1),
  item_count: z.number().int().nonnegative(),
  per_specialty: z.array(specialtyBreakdownSchema).default([]),
  completed_at: z.iso.datetime().optional(),
});
export type SimulacroResult = z.infer<typeof simulacroResultSchema>;
