import { z } from 'zod';

/** Learning paths por especialidad (RF-86 a RF-89). */

export const pathDifficultySchema = z.enum(['beginner', 'intermediate', 'advanced']);
export type PathDifficulty = z.infer<typeof pathDifficultySchema>;

/** Resumen de itinerario para catálogo. */
export const learningPathSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1),
  description: z.string().min(1),
  specialty: z.string().optional(),
  difficulty: pathDifficultySchema,
  total_items: z.number().int().nonnegative(),
  estimated_hours: z.number().nonnegative().optional(),
  enrolled: z.boolean().optional(),
});
export type LearningPath = z.infer<typeof learningPathSchema>;

/** Catálogo paginado por cursor. */
export const pathsListResponseSchema = z.object({
  data: z.array(learningPathSchema),
  next_cursor: z.string().nullable(),
});
export type PathsListResponse = z.infer<typeof pathsListResponseSchema>;

/** Módulo secuencial dentro de un itinerario, con prerrequisitos. */
export const learningPathModuleSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1),
  description: z.string().optional(),
  display_order: z.number().int().nonnegative(),
  item_count: z.number().int().nonnegative().default(0),
  prerequisite_module_id: z.uuid().nullable().optional(),
  completed: z.boolean().optional(),
});
export type LearningPathModule = z.infer<typeof learningPathModuleSchema>;

/** Respuesta a GET /paths/{id}: detalle + módulos. */
export const learningPathDetailResponseSchema = z.object({
  path: learningPathSchema,
  modules: z.array(learningPathModuleSchema),
});
export type LearningPathDetailResponse = z.infer<typeof learningPathDetailResponseSchema>;

/** Progreso de un usuario en un itinerario (user_path_progress). */
export const userPathProgressSchema = z.object({
  path_id: z.uuid(),
  current_module_id: z.uuid().nullable(),
  completed_modules: z.number().int().nonnegative(),
  total_items_done: z.number().int().nonnegative(),
  started_at: z.iso.datetime(),
  completed_at: z.iso.datetime().nullable(),
});
export type UserPathProgress = z.infer<typeof userPathProgressSchema>;

/** Respuesta a POST /paths/{id}/enroll. */
export const enrollResponseSchema = z.object({
  progress: userPathProgressSchema,
});
export type EnrollResponse = z.infer<typeof enrollResponseSchema>;

/** Ítem público mínimo (siguiente ítem sugerido tras enrolar). */
export const pathItemSummarySchema = z.object({
  id: z.uuid(),
  stem: z.string().min(1),
  specialty: z.string().optional(),
});
export type PathItemSummary = z.infer<typeof pathItemSummarySchema>;

/** Respuesta a GET /me/paths. */
export const myPathsResponseSchema = z.object({
  data: z.array(userPathProgressSchema.extend({ path: learningPathSchema.optional() })),
  next_module_items: z.array(pathItemSummarySchema).default([]),
});
export type MyPathsResponse = z.infer<typeof myPathsResponseSchema>;

/** Un día del plan de estudio semanal (DKT+FSRS). */
export const studyPlanDaySchema = z.object({
  date: z.iso.date(),
  reviews_due: z.number().int().nonnegative(),
  new_items: z.number().int().nonnegative(),
  path_items: z.array(
    z.object({
      path_id: z.uuid(),
      module_id: z.uuid(),
      item_id: z.uuid(),
    }),
  ),
  estimated_hours: z.number().nonnegative(),
});
export type StudyPlanDay = z.infer<typeof studyPlanDaySchema>;

/** Respuesta a GET /me/study-plan. */
export const studyPlanSchema = z.object({
  week_start: z.iso.date(),
  week_end: z.iso.date(),
  days: z.array(studyPlanDaySchema),
  focus_specialties: z.array(
    z.object({
      code: z.string(),
      reason: z.string(),
    }),
  ),
});
export type StudyPlan = z.infer<typeof studyPlanSchema>;
