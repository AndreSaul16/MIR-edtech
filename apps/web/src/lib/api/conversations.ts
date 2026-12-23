import { z } from 'zod';
import { apiFetch, ApiError } from '@/lib/api/client';
import {
  conversationMessageSchema,
  conversationSchema,
  type Conversation,
  type ConversationMessage,
} from '@/lib/schemas/conversations';

export const DEMO_CONVERSATION_ID = 'demo-conversation';

function demoConversation(userId: string): Conversation {
  return {
    id: DEMO_CONVERSATION_ID,
    user_id: userId,
    title: 'Dudas de Cardiología',
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
  };
}

function demoConversations(userId: string): Conversation[] {
  return [
    demoConversation(userId),
  ];
}

function demoMessages(conversationId: string): ConversationMessage[] {
  return [
    {
      id: 'demo-msg-1',
      conversation_id: conversationId,
      role: 'user',
      content: '¿Cuál es el fármaco de primera línea en la insuficiencia cardíaca con FEVI reducida?',
      citations: [],
      follow_ups: [],
      nli_verified: false,
      is_medical: true,
      provider: null,
      created_at: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    },
    {
      id: 'demo-msg-2',
      conversation_id: conversationId,
      role: 'assistant',
      content:
        'Los IECA (o ARA-II si hay intolerancia) son primera línea en IC-FEr, junto a betabloqueantes ' +
        'y antagonistas de la aldosterona. Reducen mortalidad y hospitalizaciones.',
      citations: [
        {
          chunk_id: 'demo-chunk-1',
          source_id: 'demo-source-1',
          title: 'Guía ESC Insuficiencia Cardíaca 2021',
          snippet: 'Los IECA/ARA-II están indicados en todos los pacientes con IC-FEr sintomática…',
        },
      ],
      follow_ups: ['¿Cuándo se añade un ARNI?', '¿Qué dosis inicial de enalapril se recomienda?'],
      nli_verified: true,
      is_medical: true,
      provider: 'demo',
      created_at: new Date(Date.now() - 1000 * 60 * 60 * 3 + 30_000).toISOString(),
    },
  ];
}

/** Lista las conversaciones del tutor de un usuario. Cae a una conversación demo si offline. */
export async function listConversations(userId: string): Promise<Conversation[]> {
  const params = new URLSearchParams({ user_id: userId });
  try {
    return await apiFetch(`tutor/conversations?${params.toString()}`, z.array(conversationSchema));
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoConversations(userId);
    }
    throw error;
  }
}

/** Historial de mensajes de una conversación. Cae a un historial demo si offline. */
export async function getConversationMessages(conversationId: string): Promise<ConversationMessage[]> {
  try {
    return await apiFetch(
      `tutor/conversations/${conversationId}/messages`,
      z.array(conversationMessageSchema),
    );
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoMessages(conversationId);
    }
    if (conversationId === DEMO_CONVERSATION_ID) {
      return demoMessages(conversationId);
    }
    throw error;
  }
}

/** Crea una conversación nueva del tutor. */
export async function createConversation(userId: string, title?: string): Promise<Conversation> {
  try {
    return await apiFetch('tutor/conversations', conversationSchema, {
      method: 'POST',
      body: { user_id: userId, title },
    });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoConversation(userId);
    }
    throw error;
  }
}
