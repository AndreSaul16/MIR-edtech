import { z } from 'zod';

/** Recomendación híbrida: content-based + collaborative filtering + gaps DKT (RF-90 a RF-92). */

export const recommendedItemSchema = z.object({
  item_id: z.uuid(),
  reason: z.string().min(1),
  score: z.number(),
});
export type RecommendedItem = z.infer<typeof recommendedItemSchema>;

export const recommendedPathSchema = z.object({
  path_id: z.uuid(),
  reason: z.string().min(1),
});
export type RecommendedPath = z.infer<typeof recommendedPathSchema>;

/** Respuesta a GET /recommendations/next. */
export const recommendationsResponseSchema = z.object({
  items: z.array(recommendedItemSchema),
  paths: z.array(recommendedPathSchema),
});
export type RecommendationsResponse = z.infer<typeof recommendationsResponseSchema>;

export const itemSummarySchema = z.object({
  id: z.uuid(),
  stem: z.string().min(1),
  specialty: z.string().optional(),
});
export type ItemSummary = z.infer<typeof itemSummarySchema>;

/** Respuesta a GET /items/{id}/related. */
export const relatedItemsResponseSchema = z.object({
  data: z.array(itemSummarySchema),
  reasons: z.array(z.string()),
});
export type RelatedItemsResponse = z.infer<typeof relatedItemsResponseSchema>;

/** Opción MCQ de un ítem (detalle completo). */
export const itemOptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
});
export type ItemOption = z.infer<typeof itemOptionSchema>;

/** Ítem individual con enunciado, opciones y explicación (GET /items/{id}). */
export const itemDetailSchema = z.object({
  id: z.uuid(),
  stem: z.string().min(1),
  options: z.array(itemOptionSchema).min(2).max(5),
  specialty: z.string().optional(),
  correct_option_id: z.string().optional(),
  explanation: z.string().optional(),
});
export type ItemDetail = z.infer<typeof itemDetailSchema>;
