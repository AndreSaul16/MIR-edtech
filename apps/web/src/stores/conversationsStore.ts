import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { listConversations } from '@/lib/api/conversations';
import type { Conversation } from '@/lib/schemas/conversations';

interface ConversationsStore {
  conversations: Conversation[];
  loading: boolean;
  error: string | null;
  fetchConversations: (userId: string) => Promise<void>;
}

/**
 * Historial de conversaciones del tutor. Solo persiste metadatos (id/título/fechas) para
 * pintar la lista al instante entre sesiones; el contenido de los mensajes (consultas
 * médicas del usuario) nunca se persiste aquí y se recarga siempre desde el servidor.
 */
export const useConversationsStore = create<ConversationsStore>()(
  persist(
    (set) => ({
      conversations: [],
      loading: false,
      error: null,

      fetchConversations: async (userId) => {
        set({ loading: true, error: null });
        try {
          const conversations = await listConversations(userId);
          set({ conversations, loading: false });
        } catch {
          set({ error: 'No se pudo cargar el historial de conversaciones', loading: false });
        }
      },
    }),
    {
      name: 'mir-conversations',
      partialize: (state) => ({ conversations: state.conversations }),
    },
  ),
);
