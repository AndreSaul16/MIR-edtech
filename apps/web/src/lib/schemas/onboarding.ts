import { z } from 'zod';

/** Opción MCQ del ítem de assessment inicial. */
export const assessmentOptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
});
export type AssessmentOption = z.infer<typeof assessmentOptionSchema>;

/** Ítem público servido durante el assessment de onboarding (sin clave de respuesta). */
export const assessmentItemSchema = z.object({
  id: z.uuid(),
  stem: z.string().min(1),
  options: z.array(assessmentOptionSchema).min(2).max(5),
  specialty: z.string().optional(),
});
export type AssessmentItem = z.infer<typeof assessmentItemSchema>;

/** POST /onboarding/start */
export const onboardingStartResponseSchema = z.object({
  onboarding_id: z.uuid(),
  assessment_items: z.array(assessmentItemSchema).min(1),
});
export type OnboardingStartResponse = z.infer<typeof onboardingStartResponseSchema>;

/** Respuesta individual enviada en el assessment. */
export const assessmentResponseInputSchema = z.object({
  item_id: z.uuid(),
  selected_option: z.string().min(1),
  response_time_ms: z.number().int().nonnegative(),
});
export type AssessmentResponseInput = z.infer<typeof assessmentResponseInputSchema>;

/** POST /onboarding/{id}/assessment/submit */
export const assessmentSubmitInputSchema = z.object({
  responses: z.array(assessmentResponseInputSchema).min(1),
});
export type AssessmentSubmitInput = z.infer<typeof assessmentSubmitInputSchema>;

export const specialtyMasterySchema = z.object({
  specialty_id: z.uuid(),
  code: z.string(),
  p_mastery: z.number().min(0).max(1),
  status: z.string(),
});
export type SpecialtyMastery = z.infer<typeof specialtyMasterySchema>;

export const pathRecommendationSchema = z.object({
  path_id: z.uuid(),
  reason: z.string(),
});
export type PathRecommendation = z.infer<typeof pathRecommendationSchema>;

export const assessmentSubmitResponseSchema = z.object({
  baseline: z.object({
    per_specialty: z.array(specialtyMasterySchema),
    overall_theta: z.number(),
  }),
  recommendations: z.array(pathRecommendationSchema),
});
export type AssessmentSubmitResponse = z.infer<typeof assessmentSubmitResponseSchema>;

/** Preferencias enviadas al completar el onboarding. */
export const onboardingPreferencesSchema = z.object({
  daily_new_limit: z.number().int().positive().optional(),
  daily_review_cap: z.number().int().positive().optional(),
  notification_prefs: z.record(z.string(), z.unknown()).optional(),
});
export type OnboardingPreferences = z.infer<typeof onboardingPreferencesSchema>;

/** POST /onboarding/{id}/complete */
export const onboardingCompleteInputSchema = z.object({
  preferences: onboardingPreferencesSchema,
});
export type OnboardingCompleteInput = z.infer<typeof onboardingCompleteInputSchema>;

export const onboardingCompleteResponseSchema = z.object({
  user: z.object({
    email: z.string(),
    display_name: z.string().optional(),
  }),
  baseline_snapshot: z.object({
    snapshot_id: z.uuid(),
  }),
});
export type OnboardingCompleteResponse = z.infer<typeof onboardingCompleteResponseSchema>;

/** Datos locales del paso "perfil" del wizard (no viajan tal cual al backend). */
export const onboardingProfileStepSchema = z.object({
  bio: z.string().max(500).optional(),
  used_spaced_repetition: z.boolean(),
  cards_per_day: z.number().int().min(0).max(500),
});
export type OnboardingProfileStep = z.infer<typeof onboardingProfileStepSchema>;

/** Datos locales del paso "objetivo MIR" del wizard. */
export const onboardingGoalStepSchema = z.object({
  target_specialty: z.string().min(1, { error: 'Elige una especialidad objetivo' }),
  exam_year: z.number().int().min(2024).max(2100),
});
export type OnboardingGoalStep = z.infer<typeof onboardingGoalStepSchema>;
