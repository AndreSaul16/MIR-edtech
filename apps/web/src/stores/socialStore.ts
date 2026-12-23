import { create } from 'zustand';
import type { GroupMessage, GroupSummary, MemberPresence } from '@/lib/schemas/social';

interface SocialStore {
  groups: GroupSummary[];
  /** Presencia de miembros indexada por user_id (opt-in, solo grupos abiertos). */
  presence: Record<string, MemberPresence>;
  /** Mensajes de chat indexados por group_id, orden cronológico ascendente. */
  messages: Record<string, GroupMessage[]>;

  setGroups: (groups: GroupSummary[]) => void;
  upsertGroup: (group: GroupSummary) => void;
  setMessages: (groupId: string, messages: GroupMessage[]) => void;
  addMessage: (groupId: string, message: GroupMessage) => void;
  setPresenceList: (members: MemberPresence[]) => void;
  updatePresence: (userId: string, presence: MemberPresence['presence']) => void;
  removePresence: (userId: string) => void;
}

export const useSocialStore = create<SocialStore>((set) => ({
  groups: [],
  presence: {},
  messages: {},

  setGroups: (groups) => set({ groups }),

  upsertGroup: (group) =>
    set((state) => {
      const exists = state.groups.some((g) => g.id === group.id);
      return {
        groups: exists
          ? state.groups.map((g) => (g.id === group.id ? group : g))
          : [group, ...state.groups],
      };
    }),

  setMessages: (groupId, messages) =>
    set((state) => ({ messages: { ...state.messages, [groupId]: messages } })),

  addMessage: (groupId, message) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [groupId]: [...(state.messages[groupId] ?? []), message],
      },
    })),

  setPresenceList: (members) =>
    set(() => ({
      presence: Object.fromEntries(members.map((member) => [member.user_id, member])),
    })),

  updatePresence: (userId, presence) =>
    set((state) => {
      const current = state.presence[userId];
      if (!current) return state;
      return { presence: { ...state.presence, [userId]: { ...current, presence } } };
    }),

  removePresence: (userId) =>
    set((state) => {
      const next = { ...state.presence };
      delete next[userId];
      return { presence: next };
    }),
}));
