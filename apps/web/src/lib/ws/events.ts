import { z } from 'zod';
import { sessionAggregateSchema, sessionItemSchema, sessionParticipantSchema } from '@/lib/schemas/social';

/**
 * Eventos tipados del WebSocket de sesión colaborativa (`/ws/sessions/{id}`).
 * Alineados con session-svc: participant_joined, participant_left, item_revealed,
 * item_answered, results_aggregated, chat_message, session_completed.
 */
export const socialWsEventSchema = z.discriminatedUnion('event', [
  z.object({ event: z.literal('participant_joined'), participant: sessionParticipantSchema }),
  z.object({ event: z.literal('participant_left'), user_id: z.string() }),
  z.object({
    event: z.literal('item_revealed'),
    index: z.number().int().nonnegative(),
    item: sessionItemSchema,
    deadline_at: z.iso.datetime(),
  }),
  z.object({
    event: z.literal('item_answered'),
    user_id: z.string(),
    item_index: z.number().int().nonnegative(),
  }),
  z.object({
    event: z.literal('results_aggregated'),
    item_index: z.number().int().nonnegative(),
    aggregate: sessionAggregateSchema,
  }),
  z.object({
    event: z.literal('chat_message'),
    user_id: z.string(),
    display_name: z.string(),
    text: z.string(),
    ts: z.iso.datetime(),
  }),
  z.object({ event: z.literal('session_completed') }),
]);
export type SocialWsEvent = z.infer<typeof socialWsEventSchema>;

/** Parsea un mensaje WS crudo; devuelve null si no matchea ningún evento conocido. */
export function parseSocialWsEvent(raw: unknown): SocialWsEvent | null {
  const result = socialWsEventSchema.safeParse(raw);
  return result.success ? result.data : null;
}

/** Mensajes salientes que el cliente puede enviar al WS de sesión. */
export type SocialWsOutgoing =
  | { action: 'answer'; item_id: string; selected_option: string; response_time_ms: number }
  | { action: 'chat_message'; text: string };
