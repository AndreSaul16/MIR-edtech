import { create } from 'zustand';
import { apiFetch, ApiError } from '@/lib/api/client';
import {
  onboardingStartResponseSchema,
  assessmentSubmitResponseSchema,
  onboardingCompleteResponseSchema,
  type AssessmentItem,
  type AssessmentResponseInput,
  type AssessmentSubmitResponse,
  type OnboardingProfileStep,
  type OnboardingGoalStep,
} from '@/lib/schemas/onboarding';

export type OnboardingStepId = 'profile' | 'goal' | 'assessment' | 'done';

const STEP_ORDER: OnboardingStepId[] = ['profile', 'goal', 'assessment', 'done'];

/** Assessment de demo (offline/gateway caído) — 4 ítems variados, coherente con RF-64. */
function demoAssessmentItems(): AssessmentItem[] {
  return [
    {
      id: '00000000-0000-4000-8000-000000000201',
      stem: '¿Cuál es la causa más frecuente de síndrome nefrótico en el adulto?',
      specialty: 'Nefrología',
      options: [
        { id: 'a', text: 'Cambios mínimos' },
        { id: 'b', text: 'Glomeruloesclerosis focal y segmentaria' },
        { id: 'c', text: 'Nefropatía membranosa' },
        { id: 'd', text: 'Nefropatía IgA' },
      ],
    },
    {
      id: '00000000-0000-4000-8000-000000000202',
      stem: 'Fármaco de primera línea en insuficiencia cardíaca con FEVI reducida:',
      specialty: 'Cardiología',
      options: [
        { id: 'a', text: 'Digoxina' },
        { id: 'b', text: 'IECA' },
        { id: 'c', text: 'Amiodarona' },
        { id: 'd', text: 'Verapamilo' },
      ],
    },
    {
      id: '00000000-0000-4000-8000-000000000203',
      stem: 'Tríada clásica de la meningitis bacteriana aguda:',
      specialty: 'Infecciosas',
      options: [
        { id: 'a', text: 'Fiebre, rigidez de nuca, alteración del nivel de consciencia' },
        { id: 'b', text: 'Fiebre, exantema, artralgias' },
        { id: 'c', text: 'Cefalea, fotofobia, vómitos en escopetazo' },
        { id: 'd', text: 'Fiebre, tos, disnea' },
      ],
    },
    {
      id: '00000000-0000-4000-8000-000000000204',
      stem: 'Hormona elevada característicamente en el hipotiroidismo primario:',
      specialty: 'Endocrinología',
      options: [
        { id: 'a', text: 'TSH' },
        { id: 'b', text: 'T4 libre' },
        { id: 'c', text: 'T3 libre' },
        { id: 'd', text: 'Calcitonina' },
      ],
    },
  ];
}

function demoAssessmentResult(): AssessmentSubmitResponse {
  return {
    baseline: {
      overall_theta: 0,
      per_specialty: [
        { specialty_id: '00000000-0000-4000-8000-000000000301', code: 'NEFRO', p_mastery: 0.4, status: 'tracking' },
        { specialty_id: '00000000-0000-4000-8000-000000000302', code: 'CARD', p_mastery: 0.5, status: 'tracking' },
        { specialty_id: '00000000-0000-4000-8000-000000000303', code: 'INF', p_mastery: 0.35, status: 'tracking' },
        { specialty_id: '00000000-0000-4000-8000-000000000304', code: 'ENDO', p_mastery: 0.45, status: 'tracking' },
      ],
    },
    recommendations: [
      { path_id: '00000000-0000-4000-8000-000000000401', reason: 'Refuerza tus especialidades con menor dominio inicial.' },
    ],
  };
}

interface OnboardingState {
  step: OnboardingStepId;
  onboardingId: string | null;
  assessmentItems: AssessmentItem[];
  currentItemIndex: number;
  responses: AssessmentResponseInput[];
  profileStep: OnboardingProfileStep;
  goalStep: OnboardingGoalStep | null;
  result: AssessmentSubmitResponse | null;
  loading: boolean;
  error: string | null;

  setProfileStep: (input: OnboardingProfileStep) => void;
  setGoalStep: (input: OnboardingGoalStep) => void;
  goToStep: (step: OnboardingStepId) => void;
  nextStep: () => void;
  prevStep: () => void;
  startAssessment: () => Promise<void>;
  answerCurrentItem: (selectedOption: string, responseTimeMs: number) => void;
  submitAssessment: () => Promise<boolean>;
  completeOnboarding: () => Promise<boolean>;
  reset: () => void;
}

const INITIAL_PROFILE_STEP: OnboardingProfileStep = {
  bio: '',
  used_spaced_repetition: false,
  cards_per_day: 20,
};

export const useOnboardingStore = create<OnboardingState>((set, get) => ({
  step: 'profile',
  onboardingId: null,
  assessmentItems: [],
  currentItemIndex: 0,
  responses: [],
  profileStep: INITIAL_PROFILE_STEP,
  goalStep: null,
  result: null,
  loading: false,
  error: null,

  setProfileStep: (input) => set({ profileStep: input }),
  setGoalStep: (input) => set({ goalStep: input }),

  goToStep: (step) => set({ step }),

  nextStep: () => {
    const index = STEP_ORDER.indexOf(get().step);
    const next = STEP_ORDER[Math.min(index + 1, STEP_ORDER.length - 1)];
    if (next) set({ step: next });
  },

  prevStep: () => {
    const index = STEP_ORDER.indexOf(get().step);
    const prev = STEP_ORDER[Math.max(index - 1, 0)];
    if (prev) set({ step: prev });
  },

  startAssessment: async () => {
    set({ loading: true, error: null });
    try {
      const response = await apiFetch('onboarding/start', onboardingStartResponseSchema, {
        method: 'POST',
      });
      set({
        onboardingId: response.onboarding_id,
        assessmentItems: response.assessment_items,
        currentItemIndex: 0,
        responses: [],
        loading: false,
      });
    } catch (error) {
      if (error instanceof ApiError && error.offline) {
        set({
          onboardingId: crypto.randomUUID(),
          assessmentItems: demoAssessmentItems(),
          currentItemIndex: 0,
          responses: [],
          loading: false,
        });
        return;
      }
      set({ error: 'No se pudo iniciar el assessment inicial', loading: false });
    }
  },

  answerCurrentItem: (selectedOption, responseTimeMs) => {
    const { assessmentItems, currentItemIndex, responses } = get();
    const item = assessmentItems[currentItemIndex];
    if (!item) return;

    const nextResponses: AssessmentResponseInput[] = [
      ...responses.filter((r) => r.item_id !== item.id),
      { item_id: item.id, selected_option: selectedOption, response_time_ms: responseTimeMs },
    ];

    const isLast = currentItemIndex >= assessmentItems.length - 1;
    set({
      responses: nextResponses,
      currentItemIndex: isLast ? currentItemIndex : currentItemIndex + 1,
    });
  },

  submitAssessment: async () => {
    const { onboardingId, responses } = get();
    if (!onboardingId || responses.length === 0) {
      set({ error: 'Responde todas las preguntas antes de continuar' });
      return false;
    }
    set({ loading: true, error: null });
    try {
      const result = await apiFetch(
        `onboarding/${onboardingId}/assessment/submit`,
        assessmentSubmitResponseSchema,
        { method: 'POST', body: { responses } },
      );
      set({ result, loading: false });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.offline) {
        set({ result: demoAssessmentResult(), loading: false });
        return true;
      }
      set({ error: 'No se pudo calcular tu punto de partida', loading: false });
      return false;
    }
  },

  completeOnboarding: async () => {
    const { onboardingId, profileStep } = get();
    if (!onboardingId) return false;
    set({ loading: true, error: null });
    try {
      await apiFetch(`onboarding/${onboardingId}/complete`, onboardingCompleteResponseSchema, {
        method: 'POST',
        body: {
          preferences: {
            daily_new_limit: profileStep.cards_per_day,
            daily_review_cap: profileStep.cards_per_day * 2,
            notification_prefs: { used_spaced_repetition: profileStep.used_spaced_repetition },
          },
        },
      });
      set({ step: 'done', loading: false });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.offline) {
        // Demo: no hay gateway, pero dejamos avanzar para poder mostrar la pantalla final.
        set({ step: 'done', loading: false });
        return true;
      }
      set({ error: 'No se pudo completar el onboarding', loading: false });
      return false;
    }
  },

  reset: () =>
    set({
      step: 'profile',
      onboardingId: null,
      assessmentItems: [],
      currentItemIndex: 0,
      responses: [],
      profileStep: INITIAL_PROFILE_STEP,
      goalStep: null,
      result: null,
      loading: false,
      error: null,
    }),
}));
