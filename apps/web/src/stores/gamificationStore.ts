import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Badge, Streak, Xp } from '@/lib/schemas/gamification';

interface GamificationStore {
  /** Cache en memoria compartido entre widgets (StreakCounter, XPBar, BadgeGrid). */
  xp: Xp | null;
  streak: Streak | null;
  badges: Badge[];
  /** IDs de récords ya celebrados (RecordCelebration no debe repetirlos). */
  seenRecordIds: string[];
  setXp: (xp: Xp) => void;
  setStreak: (streak: Streak) => void;
  setBadges: (badges: Badge[]) => void;
  markRecordSeen: (id: string) => void;
  isRecordSeen: (id: string) => boolean;
}

export const useGamificationStore = create<GamificationStore>()(
  persist(
    (set, get) => ({
      xp: null,
      streak: null,
      badges: [],
      seenRecordIds: [],

      setXp: (xp) => set({ xp }),
      setStreak: (streak) => set({ streak }),
      setBadges: (badges) => set({ badges }),

      markRecordSeen: (id) =>
        set((state) =>
          state.seenRecordIds.includes(id)
            ? state
            : { seenRecordIds: [...state.seenRecordIds, id] },
        ),

      isRecordSeen: (id) => get().seenRecordIds.includes(id),
    }),
    {
      name: 'mir-gamification',
      // Solo persistimos qué récords ya se celebraron; xp/streak/badges se
      // refrescan siempre desde el servidor (evita mostrar datos obsoletos).
      partialize: (state) => ({ seenRecordIds: state.seenRecordIds }),
    },
  ),
);
