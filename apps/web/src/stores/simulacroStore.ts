import { create } from 'zustand';
import { startSimulacro, answerSimulacro } from '@/lib/api/simulacro';
import type { CatItem, ContentQuota } from '@/lib/schemas/simulacro';

interface SimulacroStore {
  simulacroId: string | null;
  currentItem: CatItem | null;
  theta: number;
  se: number;
  itemCount: number;
  minItems: number;
  maxItems: number;
  seThreshold: number;
  stopped: boolean;
  /** Respuestas dadas por item_id, para poder revisar el recorrido. */
  answers: Record<string, string>;
  loading: boolean;
  error: string | null;

  startSession: (contentQuota?: ContentQuota) => Promise<string | null>;
  submitAnswer: (selectedOptionId: string) => Promise<void>;
  reset: () => void;
}

const INITIAL_STATE = {
  simulacroId: null,
  currentItem: null,
  theta: 0,
  se: 1,
  itemCount: 0,
  minItems: 10,
  maxItems: 40,
  seThreshold: 0.3,
  stopped: false,
  answers: {},
  loading: false,
  error: null,
} satisfies Omit<SimulacroStore, 'startSession' | 'submitAnswer' | 'reset'>;

/** Estado de la sesión CAT en curso: ítem actual, θ estimado y respuestas dadas. */
export const useSimulacroStore = create<SimulacroStore>((set, get) => ({
  ...INITIAL_STATE,

  startSession: async (contentQuota) => {
    set({ loading: true, error: null });
    try {
      const start = await startSimulacro(contentQuota);
      set({
        simulacroId: start.simulacro_id,
        currentItem: start.item,
        theta: start.theta,
        se: start.se,
        itemCount: start.item_count,
        minItems: start.min_items,
        maxItems: start.max_items,
        seThreshold: start.se_threshold,
        stopped: start.item === null,
        answers: {},
        loading: false,
      });
      return start.simulacro_id;
    } catch {
      set({ error: 'No se pudo iniciar el simulacro. Inténtalo de nuevo.', loading: false });
      return null;
    }
  },

  submitAnswer: async (selectedOptionId) => {
    const { simulacroId, currentItem } = get();
    if (!simulacroId || !currentItem) return;

    set((state) => ({
      answers: { ...state.answers, [currentItem.item_id]: selectedOptionId },
      loading: true,
      error: null,
    }));

    try {
      const result = await answerSimulacro(simulacroId, currentItem.item_id, selectedOptionId);
      set({
        currentItem: result.next_item,
        theta: result.theta,
        se: result.se,
        itemCount: result.item_count,
        stopped: result.stop,
        loading: false,
      });
    } catch {
      set({ error: 'No se pudo registrar la respuesta. Inténtalo de nuevo.', loading: false });
    }
  },

  reset: () => set({ ...INITIAL_STATE }),
}));
