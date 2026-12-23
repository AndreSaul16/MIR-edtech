import { z } from 'zod';

/** Perfil social opt-in (tabla user_profiles). */
export const profileSchema = z.object({
  display_name: z.string().min(1).optional(),
  bio: z.string().max(500).nullable().optional(),
  target_specialty: z.string().nullable().optional(),
  exam_year: z.number().int().min(2000).max(2100).nullable().optional(),
  show_badges: z.boolean().default(true),
  show_streak: z.boolean().default(true),
  show_specialties: z.boolean().default(true),
  show_bio: z.boolean().default(true),
  is_public: z.boolean().default(false),
});
export type Profile = z.infer<typeof profileSchema>;

/** PATCH /me/profile — todos los campos opcionales. */
export const profilePatchSchema = z.object({
  bio: z.string().max(500).nullable().optional(),
  target_specialty: z.string().nullable().optional(),
  exam_year: z.number().int().min(2000).max(2100).nullable().optional(),
  show_badges: z.boolean().optional(),
  show_streak: z.boolean().optional(),
  show_specialties: z.boolean().optional(),
  show_bio: z.boolean().optional(),
  is_public: z.boolean().optional(),
});
export type ProfilePatch = z.infer<typeof profilePatchSchema>;

/** PATCH /me/profile response envelope. */
export const profileResponseSchema = z.object({ profile: profileSchema });
export type ProfileResponse = z.infer<typeof profileResponseSchema>;

/** Categorías de badge (tabla badges.category). */
export const badgeCategorySchema = z.enum([
  'streak',
  'mastery',
  'community',
  'simulacro',
  'milestone',
  'group',
]);
export type BadgeCategory = z.infer<typeof badgeCategorySchema>;

export const badgeSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  icon_url: z.string().nullable().optional(),
  category: badgeCategorySchema,
});
export type Badge = z.infer<typeof badgeSchema>;

/** Badge ya ganado, con fecha de obtención. */
export const earnedBadgeSchema = badgeSchema.extend({
  earned_at: z.iso.datetime(),
});
export type EarnedBadge = z.infer<typeof earnedBadgeSchema>;

/** Badge todavía no ganado, con progreso hacia el criterio. */
export const badgeProgressSchema = badgeSchema.extend({
  progress: z.number().min(0).max(1),
});
export type BadgeProgress = z.infer<typeof badgeProgressSchema>;

/** GET /me/badges */
export const badgesResponseSchema = z.object({
  earned: z.array(earnedBadgeSchema),
  available: z.array(badgeProgressSchema),
});
export type BadgesResponse = z.infer<typeof badgesResponseSchema>;

/** Preferencias de notificación por canal (push/email/in_app). */
export const notificationChannelPrefSchema = z.object({
  push: z.boolean(),
  email: z.boolean(),
  in_app: z.boolean(),
});
export type NotificationChannelPref = z.infer<typeof notificationChannelPrefSchema>;

export const notificationTypeSchema = z.enum([
  'review_due',
  'streak_danger',
  'forum_reply',
  'badge_earned',
  'group_invite',
  'weekly_summary',
  'improvement_detected',
  'record_broken',
]);
export type NotificationType = z.infer<typeof notificationTypeSchema>;

export const notificationPreferencesSchema = z.object({
  review_due: notificationChannelPrefSchema,
  streak_danger: notificationChannelPrefSchema,
  forum_reply: notificationChannelPrefSchema,
  badge_earned: notificationChannelPrefSchema,
  group_invite: notificationChannelPrefSchema,
  weekly_summary: notificationChannelPrefSchema,
  improvement_detected: notificationChannelPrefSchema,
  record_broken: notificationChannelPrefSchema,
  quiet_hours_start: z.string().nullable().optional(),
  quiet_hours_end: z.string().nullable().optional(),
});
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;

/** GET /notifications/preferences */
export const notificationPreferencesResponseSchema = z.object({
  preferences: notificationPreferencesSchema,
});

/** PATCH /notifications/preferences — parcial. */
export const notificationPreferencesPatchSchema = z.object({
  review_due: notificationChannelPrefSchema.partial().optional(),
  streak_danger: notificationChannelPrefSchema.partial().optional(),
  forum_reply: notificationChannelPrefSchema.partial().optional(),
  badge_earned: notificationChannelPrefSchema.partial().optional(),
  group_invite: notificationChannelPrefSchema.partial().optional(),
  weekly_summary: notificationChannelPrefSchema.partial().optional(),
  improvement_detected: notificationChannelPrefSchema.partial().optional(),
  record_broken: notificationChannelPrefSchema.partial().optional(),
  quiet_hours_start: z.string().nullable().optional(),
  quiet_hours_end: z.string().nullable().optional(),
});
export type NotificationPreferencesPatch = z.infer<typeof notificationPreferencesPatchSchema>;
