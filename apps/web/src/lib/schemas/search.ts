import { z } from 'zod';

/** Dificultad indexada en search-svc (easy | medium | hard). */
export const searchDifficultySchema = z.enum(['easy', 'medium', 'hard']);
export type SearchDifficulty = z.infer<typeof searchDifficultySchema>;

/** Resultado de búsqueda full-text sobre items (search-svc GET /search). */
export const searchHitSchema = z.object({
  item_id: z.string().min(1),
  specialty: z.string().min(1),
  difficulty: searchDifficultySchema,
  source: z.string().nullable().optional(),
  stem: z.string().min(1),
  tags: z.array(z.string()).default([]),
  score: z.number(),
});
export type SearchHit = z.infer<typeof searchHitSchema>;

/** Respuesta de GET /search. */
export const searchResponseSchema = z.object({
  query: z.string(),
  total: z.number().int().nonnegative(),
  results: z.array(searchHitSchema),
});
export type SearchResponse = z.infer<typeof searchResponseSchema>;

/** Sugerencia de autocompletado (GET /search/suggest). */
export const suggestionSchema = z.object({
  text: z.string().min(1),
  item_id: z.string().min(1),
});
export type Suggestion = z.infer<typeof suggestionSchema>;

export const suggestResponseSchema = z.object({
  query: z.string(),
  suggestions: z.array(suggestionSchema),
});
export type SuggestResponse = z.infer<typeof suggestResponseSchema>;

/** Conteo de items indexados por especialidad (GET /browse/specialties). */
export const specialtyCountSchema = z.object({
  specialty: z.string().min(1),
  count: z.number().int().nonnegative(),
});
export type SpecialtyCount = z.infer<typeof specialtyCountSchema>;

/** Último item con el que interactuó el usuario (GET /me/continue). */
export const continueItemSchema = z.object({
  item_id: z.string().min(1),
  specialty: z.string().nullable().optional(),
  last_seen_at: z.iso.datetime({ local: true }),
});
export type ContinueItem = z.infer<typeof continueItemSchema>;
