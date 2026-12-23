import { apiFetch, ApiError } from '@/lib/api/client';
import {
  acceptReplyResultSchema,
  answerSessionItemResultSchema,
  createGroupResultSchema,
  createMentorshipResultSchema,
  createMentorshipSessionResultSchema,
  createReplyResultSchema,
  createThreadResultSchema,
  forumReplyListSchema,
  forumThreadListSchema,
  forumThreadSchema,
  groupFeedSchema,
  groupGoalListSchema,
  groupGoalSchema,
  groupListSchema,
  groupMessageListSchema,
  groupSummarySchema,
  joinGroupResultSchema,
  leaveGroupResultSchema,
  sendGroupMessageResultSchema,
  sessionDetailSchema,
  startSessionResultSchema,
  voteReplyResultSchema,
  type CreateGroupResult,
  type ForumReply,
  type ForumThread,
  type ForumThreadDetail,
  type ForumThreadList,
  type GroupFeed,
  type GroupGoal,
  type GroupList,
  type GroupMessage,
  type GroupMessageList,
  type GroupSummary,
  type CollaborativeSession,
  type GroupVisibility,
  type Mentorship,
  type SessionConfig,
  type SessionItem,
  type SessionType,
} from '@/lib/schemas/social';

function idempotencyKey(): string {
  return crypto.randomUUID();
}

/* ------------------------------------------------------------------ */
/* Fallback demo — usado cuando el gateway no responde (ApiError.offline) */
/* ------------------------------------------------------------------ */

const DEMO_GROUPS: GroupSummary[] = [
  {
    id: 'a1000000-0000-4000-8000-000000000001',
    name: 'Cardio a tope',
    description: 'Repaso diario de Cardiología con simulacros semanales.',
    specialty_name: 'Cardiología',
    visibility: 'public',
    current_members: 12,
    max_members: 30,
    created_by: 'demo-user-1',
    created_at: '2026-06-01T09:00:00.000Z',
    my_role: 'member',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000002',
    name: 'MIR 2027 — Grupo oficial',
    description: 'Grupo grande de la promoción, metas semanales de repasos.',
    visibility: 'private',
    current_members: 48,
    max_members: 50,
    created_by: 'demo-user-2',
    created_at: '2026-05-20T09:00:00.000Z',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000003',
    name: 'Study buddies Nefro',
    description: 'Parejas de repaso asíncrono en Nefrología.',
    specialty_name: 'Nefrología',
    visibility: 'code',
    current_members: 4,
    max_members: 6,
    created_by: 'demo-user-3',
    created_at: '2026-06-15T09:00:00.000Z',
    my_role: 'admin',
  },
];

function demoGroup(id: string): GroupSummary {
  return DEMO_GROUPS.find((group) => group.id === id) ?? DEMO_GROUPS[0]!;
}

function demoGroupFeed(): GroupFeed {
  return {
    data: [
      {
        id: 'feed-1',
        type: 'reviews_completed',
        actor_display_name: 'María',
        message: 'María completó 20 tarjetas hoy',
        created_at: '2026-07-04T08:30:00.000Z',
      },
      {
        id: 'feed-2',
        type: 'goal_progress',
        message: 'El grupo alcanzó el 60% de la meta semanal',
        created_at: '2026-07-03T18:00:00.000Z',
      },
      {
        id: 'feed-3',
        type: 'member_joined',
        actor_display_name: 'Javier',
        message: 'Javier se unió al grupo',
        created_at: '2026-07-02T12:00:00.000Z',
      },
    ],
    next_cursor: null,
  };
}

function demoGroupGoals(groupId: string): GroupGoal[] {
  return [
    {
      id: 'goal-1',
      group_id: groupId,
      type: 'total_reviews',
      target_value: 500,
      progress: 320,
      period_start: '2026-06-29T00:00:00.000Z',
      period_end: '2026-07-06T00:00:00.000Z',
      status: 'active',
      reward_xp: 200,
    },
    {
      id: 'goal-2',
      group_id: groupId,
      type: 'simulacros_completed',
      target_value: 10,
      progress: 10,
      period_start: '2026-06-22T00:00:00.000Z',
      period_end: '2026-06-29T00:00:00.000Z',
      status: 'completed',
      reward_xp: 150,
    },
  ];
}

function demoGroupMessages(groupId: string): GroupMessage[] {
  return [
    {
      id: 'msg-1',
      group_id: groupId,
      user_id: 'demo-user-2',
      author_display_name: 'Lucía',
      body: '¡Hoy toca simulacro de Cardio a las 20h!',
      created_at: '2026-07-04T07:00:00.000Z',
    },
    {
      id: 'msg-2',
      group_id: groupId,
      user_id: 'demo-user-3',
      author_display_name: 'Javier',
      body: 'Ahí estaré, ¿alguien repasa antes?',
      created_at: '2026-07-04T07:05:00.000Z',
    },
  ];
}

const DEMO_THREADS: ForumThread[] = [
  {
    id: 'b1000000-0000-4000-8000-000000000001',
    title: '¿Por qué IECA y no ARA-II en IC-FEr de novo?',
    body: 'Tengo dudas sobre el orden de preferencia en la guía ESC 2023.',
    specialty_name: 'Cardiología',
    author_id: 'demo-user-4',
    author_display_name: 'Ana',
    tags: ['insuficiencia-cardiaca', 'farmacologia'],
    is_resolved: true,
    view_count: 142,
    reply_count: 3,
    created_at: '2026-06-30T10:00:00.000Z',
    updated_at: '2026-07-01T11:00:00.000Z',
  },
  {
    id: 'b1000000-0000-4000-8000-000000000002',
    title: 'Diferencia entre síndrome nefrótico y nefrítico en el examen',
    body: '¿Algún truco mnemotécnico que uséis para no confundirlos bajo presión?',
    specialty_name: 'Nefrología',
    author_id: 'demo-user-5',
    author_display_name: 'Pablo',
    tags: ['nefrologia', 'mnemotecnia'],
    is_resolved: false,
    view_count: 87,
    reply_count: 1,
    created_at: '2026-07-02T09:00:00.000Z',
    updated_at: '2026-07-02T09:00:00.000Z',
  },
];

/** Banco de ítems de demostración para una sesión colaborativa sin backend. */
const DEMO_SESSION_ITEMS: SessionItem[] = [
  {
    id: 'demo-item-1',
    stem: '¿Cuál es el fármaco de primera línea en la insuficiencia cardíaca con FEVI reducida?',
    options: [
      { id: 'a', text: 'Digoxina' },
      { id: 'b', text: 'IECA (p. ej. enalapril)' },
      { id: 'c', text: 'Amiodarona' },
      { id: 'd', text: 'Verapamilo' },
    ],
  },
  {
    id: 'demo-item-2',
    stem: 'La causa más frecuente de síndrome nefrótico en el adulto es:',
    options: [
      { id: 'a', text: 'Nefropatía por cambios mínimos' },
      { id: 'b', text: 'Glomeruloesclerosis focal y segmentaria' },
      { id: 'c', text: 'Nefropatía membranosa' },
      { id: 'd', text: 'Nefropatía IgA' },
    ],
  },
  {
    id: 'demo-item-3',
    stem: '¿Qué escala se usa para estimar el riesgo tromboembólico en fibrilación auricular?',
    options: [
      { id: 'a', text: 'CHA2DS2-VASc' },
      { id: 'b', text: 'HAS-BLED' },
      { id: 'c', text: 'Wells' },
      { id: 'd', text: 'TIMI' },
    ],
  },
];

function demoSessionParticipants() {
  return [
    { user_id: 'me', display_name: 'Tú', presence: 'online' as const, current_state: { item_index: 0, answered: false } },
    { user_id: 'demo-2', display_name: 'Lucía', presence: 'online' as const, current_state: { item_index: 0, answered: false } },
    { user_id: 'demo-3', display_name: 'Javier', presence: 'away' as const, current_state: { item_index: 0, answered: false } },
  ];
}

function demoSession(groupId: string, sessionId: string): CollaborativeSession {
  const now = new Date();
  const deadline = new Date(now.getTime() + 45_000);
  return {
    id: sessionId,
    group_id: groupId,
    type: 'group_study' as const,
    status: 'active' as const,
    config: {
      mode: 'synchronized' as const,
      total_items: DEMO_SESSION_ITEMS.length,
      specialty_filter: 'CARD',
      time_per_item_sec: 45,
    },
    participants: demoSessionParticipants(),
    current_item: {
      index: 0,
      item: DEMO_SESSION_ITEMS[0]!,
      revealed_at: now.toISOString(),
      deadline_at: deadline.toISOString(),
    },
  };
}

function demoThreadReplies(threadId: string): ForumReply[] {
  return [
    {
      id: 'reply-1',
      thread_id: threadId,
      author_id: 'demo-user-6',
      author_display_name: 'Dr. Marta Ruiz',
      body: 'La ESC 2023 prioriza sacubitrilo/valsartán o IECA de entrada; ARA-II queda como alternativa si hay intolerancia por tos.',
      upvotes: 14,
      is_accepted: true,
      created_at: '2026-06-30T12:00:00.000Z',
    },
    {
      id: 'reply-2',
      thread_id: threadId,
      author_id: 'demo-user-7',
      author_display_name: 'Carlos',
      body: 'Añadiría que en el MIR suelen preguntar por el ensayo PARADIGM-HF como justificación.',
      upvotes: 5,
      is_accepted: false,
      created_at: '2026-06-30T13:30:00.000Z',
    },
  ];
}

/* ------------------------------------------------------------------ */
/* Grupos                                                              */
/* ------------------------------------------------------------------ */

export async function listGroups(cursor?: string): Promise<GroupList> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  try {
    return await apiFetch(`groups${query}`, groupListSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return { data: DEMO_GROUPS, next_cursor: null };
    }
    throw error;
  }
}

export async function getGroup(groupId: string): Promise<GroupSummary> {
  try {
    return await apiFetch(`groups/${groupId}`, groupSummarySchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoGroup(groupId);
    }
    throw error;
  }
}

export interface CreateGroupInput {
  name: string;
  description?: string;
  specialty_id?: string;
  visibility: GroupVisibility;
}

export async function createGroup(input: CreateGroupInput): Promise<CreateGroupResult> {
  try {
    return await apiFetch('groups', createGroupResultSchema, {
      method: 'POST',
      body: input,
      idempotencyKey: idempotencyKey(),
    });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return { group_id: idempotencyKey(), invite_code: input.visibility === 'code' ? 'DEMO1234' : null };
    }
    throw error;
  }
}

export async function joinGroup(groupId: string, inviteCode?: string): Promise<{ role: string }> {
  try {
    return await apiFetch(`groups/${groupId}/join`, joinGroupResultSchema, {
      method: 'POST',
      body: { invite_code: inviteCode },
      idempotencyKey: idempotencyKey(),
    });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return { role: 'member' };
    }
    throw error;
  }
}

export async function leaveGroup(groupId: string): Promise<{ left: boolean }> {
  try {
    return await apiFetch(`groups/${groupId}/leave`, leaveGroupResultSchema, {
      method: 'POST',
      idempotencyKey: idempotencyKey(),
    });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return { left: true };
    }
    throw error;
  }
}

export async function getGroupFeed(groupId: string, cursor?: string): Promise<GroupFeed> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  try {
    return await apiFetch(`groups/${groupId}/feed${query}`, groupFeedSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoGroupFeed();
    }
    throw error;
  }
}

export async function getGroupGoals(groupId: string): Promise<GroupGoal[]> {
  try {
    const result = await apiFetch(`groups/${groupId}/goals`, groupGoalListSchema);
    return result.data;
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoGroupGoals(groupId);
    }
    throw error;
  }
}

export interface CreateGroupGoalInput {
  type: GroupGoal['type'];
  target_value: number;
  period_end: string;
  reward_xp?: number;
}

export async function createGroupGoal(
  groupId: string,
  input: CreateGroupGoalInput,
): Promise<GroupGoal> {
  try {
    const created = await apiFetch(`groups/${groupId}/goals`, groupGoalSchema.pick({ id: true }), {
      method: 'POST',
      body: input,
      idempotencyKey: idempotencyKey(),
    });
    return {
      id: created.id,
      group_id: groupId,
      type: input.type,
      target_value: input.target_value,
      progress: 0,
      period_start: new Date().toISOString(),
      period_end: input.period_end,
      status: 'active',
      reward_xp: input.reward_xp ?? 0,
    };
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return {
        id: idempotencyKey(),
        group_id: groupId,
        type: input.type,
        target_value: input.target_value,
        progress: 0,
        period_start: new Date().toISOString(),
        period_end: input.period_end,
        status: 'active',
        reward_xp: input.reward_xp ?? 0,
      };
    }
    throw error;
  }
}

export async function getGroupMessages(groupId: string, cursor?: string): Promise<GroupMessageList> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  try {
    return await apiFetch(`groups/${groupId}/messages${query}`, groupMessageListSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return { data: demoGroupMessages(groupId), next_cursor: null };
    }
    throw error;
  }
}

export async function sendGroupMessage(groupId: string, body: string): Promise<GroupMessage> {
  try {
    const result = await apiFetch(`groups/${groupId}/messages`, sendGroupMessageResultSchema, {
      method: 'POST',
      body: { body },
      idempotencyKey: idempotencyKey(),
    });
    return {
      id: result.message_id,
      group_id: groupId,
      user_id: 'me',
      body,
      created_at: result.created_at,
    };
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return {
        id: idempotencyKey(),
        group_id: groupId,
        user_id: 'me',
        body,
        created_at: new Date().toISOString(),
      };
    }
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* Sesiones colaborativas en tiempo real                               */
/* ------------------------------------------------------------------ */

/** `ws_url` vacío indica modo demo: el consumidor no debe intentar abrir un socket real. */
export async function startCollaborativeSession(
  groupId: string,
  type: SessionType,
  config: SessionConfig,
) {
  try {
    return await apiFetch(`sessions/start`, startSessionResultSchema, {
      method: 'POST',
      body: { group_id: groupId, type, config },
      idempotencyKey: idempotencyKey(),
    });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return { session_id: `demo-${groupId}`, ws_url: '' };
    }
    throw error;
  }
}

export async function getCollaborativeSession(sessionId: string, groupId: string) {
  try {
    const result = await apiFetch(`sessions/${sessionId}`, sessionDetailSchema);
    return result.session;
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoSession(groupId, sessionId);
    }
    throw error;
  }
}

export interface AnswerSessionItemInput {
  item_id: string;
  selected_option: string;
  response_time_ms: number;
}

export async function answerSessionItem(sessionId: string, input: AnswerSessionItemInput) {
  try {
    return await apiFetch(`sessions/${sessionId}/answer`, answerSessionItemResultSchema, {
      method: 'POST',
      body: input,
      idempotencyKey: idempotencyKey(),
    });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      const currentIndex = DEMO_SESSION_ITEMS.findIndex((item) => item.id === input.item_id);
      const isCorrect = input.selected_option === 'b';
      const nextItem = DEMO_SESSION_ITEMS[currentIndex + 1];
      return {
        aggregate: {
          correct_count: isCorrect ? 3 : 2,
          total: 3,
          avg_time_ms: input.response_time_ms,
        },
        next_item: nextItem
          ? {
              index: currentIndex + 1,
              item: nextItem,
              deadline_at: new Date(Date.now() + 45_000).toISOString(),
            }
          : null,
      };
    }
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* Foros                                                               */
/* ------------------------------------------------------------------ */

export interface ListThreadsParams {
  specialty?: string;
  status?: 'open' | 'resolved';
  cursor?: string;
}

export async function listForumThreads(params: ListThreadsParams = {}): Promise<ForumThreadList> {
  const search = new URLSearchParams();
  if (params.specialty) search.set('specialty', params.specialty);
  if (params.status) search.set('status', params.status);
  if (params.cursor) search.set('cursor', params.cursor);
  const query = search.toString() ? `?${search.toString()}` : '';
  try {
    return await apiFetch(`forum/threads${query}`, forumThreadListSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      const filtered = DEMO_THREADS.filter((thread) => {
        if (params.status === 'resolved') return thread.is_resolved;
        if (params.status === 'open') return !thread.is_resolved;
        return true;
      });
      return { data: filtered, next_cursor: null };
    }
    throw error;
  }
}

export async function getForumThreadDetail(threadId: string): Promise<ForumThreadDetail> {
  try {
    const [thread, repliesResult] = await Promise.all([
      apiFetch(`forum/threads/${threadId}`, forumThreadSchema),
      apiFetch(`forum/threads/${threadId}/replies`, forumReplyListSchema),
    ]);
    return { thread, replies: repliesResult.data };
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      const thread = DEMO_THREADS.find((t) => t.id === threadId) ?? DEMO_THREADS[0]!;
      return { thread, replies: demoThreadReplies(thread.id) };
    }
    throw error;
  }
}

export interface CreateThreadInput {
  title: string;
  body: string;
  specialty_id?: string;
  item_id?: string;
  tags?: string[];
}

export async function createForumThread(input: CreateThreadInput) {
  try {
    return await apiFetch('forum/threads', createThreadResultSchema, {
      method: 'POST',
      body: input,
      idempotencyKey: idempotencyKey(),
    });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return { thread_id: idempotencyKey() };
    }
    throw error;
  }
}

export async function replyToThread(threadId: string, body: string): Promise<ForumReply> {
  try {
    const result = await apiFetch(`forum/threads/${threadId}/replies`, createReplyResultSchema, {
      method: 'POST',
      body: { body },
      idempotencyKey: idempotencyKey(),
    });
    return {
      id: result.reply_id,
      thread_id: threadId,
      author_id: 'me',
      body,
      upvotes: 0,
      is_accepted: false,
      created_at: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return {
        id: idempotencyKey(),
        thread_id: threadId,
        author_id: 'me',
        body,
        upvotes: 0,
        is_accepted: false,
        created_at: new Date().toISOString(),
      };
    }
    throw error;
  }
}

export async function voteReply(replyId: string, vote: 1 | -1): Promise<number> {
  try {
    const result = await apiFetch(`forum/replies/${replyId}/vote`, voteReplyResultSchema, {
      method: 'POST',
      body: { vote },
      idempotencyKey: idempotencyKey(),
    });
    return result.upvotes;
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return vote;
    }
    throw error;
  }
}

export async function acceptReply(threadId: string, replyId: string): Promise<string> {
  try {
    const result = await apiFetch(`forum/threads/${threadId}/accept`, acceptReplyResultSchema, {
      method: 'POST',
      body: { reply_id: replyId },
      idempotencyKey: idempotencyKey(),
    });
    return result.accepted_reply_id;
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return replyId;
    }
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* Mentoría                                                            */
/* ------------------------------------------------------------------ */

export interface RequestMentorshipInput {
  mentee_id: string;
  specialty_id?: string;
  goals?: Record<string, unknown>;
}

export async function requestMentorship(input: RequestMentorshipInput) {
  try {
    return await apiFetch('mentorships', createMentorshipResultSchema, {
      method: 'POST',
      body: input,
      idempotencyKey: idempotencyKey(),
    });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return { mentorship_id: idempotencyKey() };
    }
    throw error;
  }
}

export interface ScheduleMentorshipSessionInput {
  scheduled_at: string;
  duration_min?: number;
}

export async function scheduleMentorshipSession(
  mentorshipId: string,
  input: ScheduleMentorshipSessionInput,
) {
  try {
    return await apiFetch(
      `mentorships/${mentorshipId}/sessions`,
      createMentorshipSessionResultSchema,
      { method: 'POST', body: input, idempotencyKey: idempotencyKey() },
    );
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return { session_id: idempotencyKey() };
    }
    throw error;
  }
}

/** Mentores destacados de demostración (no hay endpoint público de listado en el contrato). */
export function demoMentors(): Mentorship[] {
  return [
    {
      id: 'demo-mentorship-1',
      mentor_id: 'contributor-1',
      mentor_display_name: 'Dr. Marta Ruiz',
      mentor_specialty: 'Cardiología',
      mentee_id: 'me',
      status: 'active',
      started_at: '2026-06-01T00:00:00.000Z',
    },
    {
      id: 'demo-mentorship-2',
      mentor_id: 'contributor-2',
      mentor_display_name: 'Dr. Iván Torres',
      mentor_specialty: 'Nefrología',
      mentee_id: 'me',
      status: 'active',
      started_at: '2026-06-10T00:00:00.000Z',
    },
  ];
}
