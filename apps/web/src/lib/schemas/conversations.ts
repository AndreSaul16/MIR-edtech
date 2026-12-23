import { z } from 'zod';

/** Cita trazable devuelta por el RAG del tutor (misma forma que el evento SSE `citations`). */
export const conversationCitationSchema = z.object({
  chunk_id: z.string().min(1),
  source_id: z.string().min(1),
  title: z.string().min(1),
  snippet: z.string(),
});
export type ConversationCitation = z.infer<typeof conversationCitationSchema>;

/** Conversación del tutor (tutor_conversations). */
export const conversationSchema = z.object({
  id: z.string().min(1),
  user_id: z.string().min(1),
  title: z.string().nullable(),
  created_at: z.iso.datetime({ local: true }),
  updated_at: z.iso.datetime({ local: true }),
});
export type Conversation = z.infer<typeof conversationSchema>;

/** Rol del emisor de un mensaje. */
export const messageRoleSchema = z.enum(['user', 'assistant']);
export type MessageRole = z.infer<typeof messageRoleSchema>;

/** Mensaje persistido de una conversación (tutor_messages). */
export const conversationMessageSchema = z.object({
  id: z.string().min(1),
  conversation_id: z.string().min(1),
  role: messageRoleSchema,
  content: z.string(),
  citations: z.array(conversationCitationSchema).default([]),
  follow_ups: z.array(z.string()).default([]),
  nli_verified: z.boolean().default(false),
  is_medical: z.boolean().default(true),
  provider: z.string().nullable().optional(),
  created_at: z.iso.datetime({ local: true }),
});
export type ConversationMessage = z.infer<typeof conversationMessageSchema>;
