import { z } from 'zod';

/** Visibilidad de un grupo de estudio. */
export const groupVisibilitySchema = z.enum(['public', 'private', 'code']);
export type GroupVisibility = z.infer<typeof groupVisibilitySchema>;

/** Rol dentro de un grupo. */
export const groupRoleSchema = z.enum(['admin', 'member']);
export type GroupRole = z.infer<typeof groupRoleSchema>;

/** Resumen de grupo (listado). */
export const groupSummarySchema = z.object({
  id: z.string(),
  name: z.string().min(3).max(100),
  description: z.string().optional(),
  specialty_id: z.string().optional(),
  specialty_name: z.string().optional(),
  visibility: groupVisibilitySchema,
  current_members: z.number().int().nonnegative(),
  max_members: z.number().int().positive(),
  created_by: z.string(),
  created_at: z.iso.datetime(),
  /** Presente solo si el usuario actual es miembro. */
  my_role: groupRoleSchema.optional(),
});
export type GroupSummary = z.infer<typeof groupSummarySchema>;

/** Página de resultados con cursor (patrón común de listados social-svc). */
export function paginatedSchema<T extends z.ZodTypeAny>(item: T) {
  return z.object({
    data: z.array(item),
    next_cursor: z.string().nullable(),
  });
}
export const groupListSchema = paginatedSchema(groupSummarySchema);
export type GroupList = z.infer<typeof groupListSchema>;

/** Respuesta al crear un grupo. */
export const createGroupResultSchema = z.object({
  group_id: z.string(),
  invite_code: z.string().nullable(),
});
export type CreateGroupResult = z.infer<typeof createGroupResultSchema>;

export const joinGroupResultSchema = z.object({ role: groupRoleSchema });
export const leaveGroupResultSchema = z.object({ left: z.boolean() });

/** Entrada del feed de actividad del grupo (opt-in, sin datos sensibles). */
export const groupActivitySchema = z.object({
  id: z.string(),
  type: z.string(),
  message: z.string(),
  actor_display_name: z.string().optional(),
  created_at: z.iso.datetime(),
});
export type GroupActivity = z.infer<typeof groupActivitySchema>;
export const groupFeedSchema = paginatedSchema(groupActivitySchema);
export type GroupFeed = z.infer<typeof groupFeedSchema>;

/** Meta grupal cuantificable. */
export const groupGoalTypeSchema = z.enum([
  'total_reviews',
  'members_pass_threshold',
  'streak_days',
  'simulacros_completed',
]);
export type GroupGoalType = z.infer<typeof groupGoalTypeSchema>;

export const groupGoalStatusSchema = z.enum(['active', 'completed', 'failed', 'cancelled']);
export type GroupGoalStatus = z.infer<typeof groupGoalStatusSchema>;

export const groupGoalSchema = z.object({
  id: z.string(),
  group_id: z.string(),
  type: groupGoalTypeSchema,
  target_value: z.number().int().positive(),
  progress: z.number().int().nonnegative(),
  period_start: z.iso.datetime(),
  period_end: z.iso.datetime(),
  status: groupGoalStatusSchema,
  reward_xp: z.number().int().nonnegative(),
});
export type GroupGoal = z.infer<typeof groupGoalSchema>;
export const groupGoalListSchema = z.object({ data: z.array(groupGoalSchema) });

/** Mensaje de chat de grupo. */
export const groupMessageSchema = z.object({
  id: z.string(),
  group_id: z.string(),
  user_id: z.string(),
  author_display_name: z.string().optional(),
  body: z.string().min(1).max(2000),
  created_at: z.iso.datetime(),
});
export type GroupMessage = z.infer<typeof groupMessageSchema>;
export const groupMessageListSchema = paginatedSchema(groupMessageSchema);
export type GroupMessageList = z.infer<typeof groupMessageListSchema>;

export const sendGroupMessageResultSchema = z.object({
  message_id: z.string(),
  created_at: z.iso.datetime(),
});

/** Hilo de foro. */
export const forumThreadSchema = z.object({
  id: z.string(),
  title: z.string().min(5).max(200),
  body: z.string().min(1),
  specialty_id: z.string().optional(),
  specialty_name: z.string().optional(),
  item_id: z.string().optional(),
  author_id: z.string(),
  author_display_name: z.string().optional(),
  tags: z.array(z.string()).default([]),
  is_resolved: z.boolean(),
  view_count: z.number().int().nonnegative(),
  reply_count: z.number().int().nonnegative(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
});
export type ForumThread = z.infer<typeof forumThreadSchema>;
export const forumThreadListSchema = paginatedSchema(forumThreadSchema);
export type ForumThreadList = z.infer<typeof forumThreadListSchema>;

export const createThreadResultSchema = z.object({ thread_id: z.string() });

/** Respuesta a un hilo de foro. */
export const forumReplySchema = z.object({
  id: z.string(),
  thread_id: z.string(),
  author_id: z.string(),
  author_display_name: z.string().optional(),
  body: z.string().min(1),
  upvotes: z.number().int(),
  is_accepted: z.boolean(),
  created_at: z.iso.datetime(),
  /** Voto del usuario actual, si el backend lo expone. */
  my_vote: z.union([z.literal(1), z.literal(-1), z.literal(0)]).optional(),
});
export type ForumReply = z.infer<typeof forumReplySchema>;
export const forumReplyListSchema = z.object({ data: z.array(forumReplySchema) });

export const createReplyResultSchema = z.object({ reply_id: z.string() });
export const voteReplyResultSchema = z.object({ upvotes: z.number().int() });
export const acceptReplyResultSchema = z.object({
  is_resolved: z.literal(true),
  accepted_reply_id: z.string(),
});

/** Hilo completo (detalle) = metadatos + respuestas. */
export const forumThreadDetailSchema = z.object({
  thread: forumThreadSchema,
  replies: z.array(forumReplySchema),
});
export type ForumThreadDetail = z.infer<typeof forumThreadDetailSchema>;

/** Mentoría médico → opositor. */
export const mentorshipStatusSchema = z.enum(['active', 'completed', 'cancelled']);

export const mentorshipSchema = z.object({
  id: z.string(),
  mentor_id: z.string(),
  mentor_display_name: z.string().optional(),
  mentor_specialty: z.string().optional(),
  mentee_id: z.string(),
  status: mentorshipStatusSchema,
  specialty_id: z.string().optional(),
  started_at: z.iso.datetime(),
  ended_at: z.iso.datetime().optional(),
});
export type Mentorship = z.infer<typeof mentorshipSchema>;

export const createMentorshipResultSchema = z.object({ mentorship_id: z.string() });

export const mentorshipSessionSchema = z.object({
  id: z.string(),
  mentorship_id: z.string(),
  scheduled_at: z.iso.datetime(),
  duration_min: z.number().int().min(15).max(180),
  status: z.enum(['scheduled', 'completed', 'cancelled', 'no_show']),
  notes: z.string().optional(),
});
export type MentorshipSession = z.infer<typeof mentorshipSessionSchema>;

export const createMentorshipSessionResultSchema = z.object({ session_id: z.string() });

/** Presencia en tiempo real de un miembro (opt-in). */
export const presenceStatusSchema = z.enum(['online', 'away', 'offline']);
export type PresenceStatus = z.infer<typeof presenceStatusSchema>;

export const memberPresenceSchema = z.object({
  user_id: z.string(),
  display_name: z.string(),
  presence: presenceStatusSchema,
});
export type MemberPresence = z.infer<typeof memberPresenceSchema>;

/** Participante de una sesión colaborativa en tiempo real. */
export const sessionParticipantSchema = z.object({
  user_id: z.string(),
  display_name: z.string(),
  presence: presenceStatusSchema,
  current_state: z
    .object({
      item_index: z.number().int().nonnegative(),
      answered: z.boolean(),
    })
    .optional(),
});
export type SessionParticipant = z.infer<typeof sessionParticipantSchema>;

/** Ítem MCQ expuesto durante una sesión colaborativa (sin clave de respuesta). */
export const sessionItemSchema = z.object({
  id: z.string(),
  stem: z.string(),
  options: z.array(z.object({ id: z.string(), text: z.string() })).min(2),
});
export type SessionItem = z.infer<typeof sessionItemSchema>;

export const sessionAggregateSchema = z.object({
  correct_count: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  avg_time_ms: z.number().nonnegative(),
});
export type SessionAggregate = z.infer<typeof sessionAggregateSchema>;

/** Config de una sesión colaborativa (POST /sessions/start). */
export const sessionConfigSchema = z.object({
  mode: z.enum(['synchronized', 'async_buddy']),
  total_items: z.number().int().positive(),
  specialty_filter: z.string().optional(),
  time_per_item_sec: z.number().int().positive(),
});
export type SessionConfig = z.infer<typeof sessionConfigSchema>;

export const sessionTypeSchema = z.enum(['group_study', 'study_buddy', 'simulacro_group']);
export type SessionType = z.infer<typeof sessionTypeSchema>;

export const startSessionResultSchema = z.object({
  session_id: z.string(),
  ws_url: z.string(),
});
export type StartSessionResult = z.infer<typeof startSessionResultSchema>;

/** Estado completo de una sesión colaborativa (GET /sessions/{id}). */
export const collaborativeSessionSchema = z.object({
  id: z.string(),
  group_id: z.string(),
  type: sessionTypeSchema,
  status: z.enum(['waiting', 'active', 'completed', 'abandoned']),
  config: sessionConfigSchema,
  participants: z.array(sessionParticipantSchema),
  current_item: z
    .object({
      index: z.number().int().nonnegative(),
      item: sessionItemSchema,
      revealed_at: z.iso.datetime(),
      deadline_at: z.iso.datetime(),
    })
    .nullable(),
});
export type CollaborativeSession = z.infer<typeof collaborativeSessionSchema>;
export const sessionDetailSchema = z.object({ session: collaborativeSessionSchema });

export const answerSessionItemResultSchema = z.object({
  aggregate: sessionAggregateSchema,
  next_item: z
    .object({
      index: z.number().int().nonnegative(),
      item: sessionItemSchema,
      deadline_at: z.iso.datetime(),
    })
    .nullable(),
});
export type AnswerSessionItemResult = z.infer<typeof answerSessionItemResultSchema>;
