import { apiFetch, ApiError } from '@/lib/api/client';
import {
  pathsListResponseSchema,
  learningPathDetailResponseSchema,
  enrollResponseSchema,
  myPathsResponseSchema,
  studyPlanSchema,
  type LearningPath,
  type PathsListResponse,
  type LearningPathDetailResponse,
  type EnrollResponse,
  type MyPathsResponse,
  type StudyPlan,
  type PathDifficulty,
} from '@/lib/schemas/paths';

/** Itinerarios de demostración (deterministas) para ejercitar la UI sin backend. */
const DEMO_PATHS: LearningPath[] = [
  {
    id: '44444444-4444-4444-8444-444444444441',
    title: 'Cardiología completa',
    description: 'Del ECG básico al manejo de la insuficiencia cardíaca avanzada.',
    specialty: 'Cardiología',
    difficulty: 'intermediate',
    total_items: 120,
    estimated_hours: 18,
    enrolled: true,
  },
  {
    id: '44444444-4444-4444-8444-444444444442',
    title: 'Nefrología esencial',
    description: 'Síndromes glomerulares, ERC y trastornos hidroelectrolíticos.',
    specialty: 'Nefrología',
    difficulty: 'beginner',
    total_items: 80,
    estimated_hours: 12,
    enrolled: false,
  },
  {
    id: '44444444-4444-4444-8444-444444444443',
    title: 'Endocrinología avanzada',
    description: 'Diabetes, tiroides y trastornos suprarrenales para preguntas de alto nivel.',
    specialty: 'Endocrinología',
    difficulty: 'advanced',
    total_items: 95,
    estimated_hours: 15,
    enrolled: false,
  },
];

function demoPathsList(specialty?: string, difficulty?: string): PathsListResponse {
  const data = DEMO_PATHS.filter(
    (path) =>
      (!specialty || path.specialty === specialty) && (!difficulty || path.difficulty === difficulty),
  );
  return { data, next_cursor: null };
}

function demoPathDetail(id: string): LearningPathDetailResponse {
  const path = DEMO_PATHS.find((p) => p.id === id) ?? DEMO_PATHS[0]!;
  return {
    path,
    modules: [
      {
        id: '55555555-5555-4555-8555-555555555551',
        title: 'Fundamentos',
        description: 'Conceptos base y fisiopatología.',
        display_order: 1,
        item_count: 20,
        prerequisite_module_id: null,
        completed: true,
      },
      {
        id: '55555555-5555-4555-8555-555555555552',
        title: 'Casos clínicos',
        description: 'Escenarios integrados de diagnóstico y manejo.',
        display_order: 2,
        item_count: 30,
        prerequisite_module_id: '55555555-5555-4555-8555-555555555551',
        completed: false,
      },
      {
        id: '55555555-5555-4555-8555-555555555553',
        title: 'Repaso avanzado',
        description: 'Preguntas de alta dificultad estilo MIR.',
        display_order: 3,
        item_count: 15,
        prerequisite_module_id: '55555555-5555-4555-8555-555555555552',
        completed: false,
      },
    ],
  };
}

function demoEnroll(pathId: string): EnrollResponse {
  return {
    progress: {
      path_id: pathId,
      current_module_id: '55555555-5555-4555-8555-555555555551',
      completed_modules: 0,
      total_items_done: 0,
      started_at: new Date().toISOString(),
      completed_at: null,
    },
  };
}

function demoMyPaths(): MyPathsResponse {
  return {
    data: [
      {
        path_id: DEMO_PATHS[0]!.id,
        current_module_id: '55555555-5555-4555-8555-555555555552',
        completed_modules: 1,
        total_items_done: 20,
        started_at: new Date(Date.now() - 7 * 86_400_000).toISOString(),
        completed_at: null,
        path: DEMO_PATHS[0],
      },
    ],
    next_module_items: [
      { id: '66666666-6666-4666-8666-666666666661', stem: 'Manejo del shock cardiogénico', specialty: 'Cardiología' },
    ],
  };
}

function demoStudyPlan(): StudyPlan {
  const today = new Date();
  const day = (offset: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  return {
    week_start: day(0),
    week_end: day(6),
    days: Array.from({ length: 7 }, (_, i) => ({
      date: day(i),
      reviews_due: 12 - i,
      new_items: 5,
      path_items:
        i % 2 === 0
          ? [
              {
                path_id: DEMO_PATHS[0]!.id,
                module_id: '55555555-5555-4555-8555-555555555552',
                item_id: '66666666-6666-4666-8666-666666666661',
              },
            ]
          : [],
      estimated_hours: 1.5,
    })),
    focus_specialties: [
      { code: 'NEF', reason: 'DKT gap detectado en Nefrología' },
      { code: 'END', reason: 'DKT gap detectado en Endocrinología' },
    ],
  };
}

/** Catálogo de itinerarios; cae a demo si el gateway no responde. */
export async function listPaths(filters?: {
  specialty?: string;
  difficulty?: PathDifficulty;
}): Promise<PathsListResponse> {
  const params = new URLSearchParams();
  if (filters?.specialty) params.set('specialty', filters.specialty);
  if (filters?.difficulty) params.set('difficulty', filters.difficulty);
  const query = params.toString();
  try {
    return await apiFetch(`paths${query ? `?${query}` : ''}`, pathsListResponseSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoPathsList(filters?.specialty, filters?.difficulty);
    }
    throw error;
  }
}

/** Detalle de un itinerario con sus módulos; cae a demo si el gateway no responde. */
export async function getPathDetail(id: string): Promise<LearningPathDetailResponse> {
  try {
    return await apiFetch(`paths/${id}`, learningPathDetailResponseSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoPathDetail(id);
    }
    throw error;
  }
}

/** Inscribe al usuario en un itinerario; cae a demo si el gateway no responde. */
export async function enrollInPath(id: string): Promise<EnrollResponse> {
  try {
    return await apiFetch(`paths/${id}/enroll`, enrollResponseSchema, { method: 'POST' });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoEnroll(id);
    }
    throw error;
  }
}

/** Itinerarios en los que el usuario está inscrito; cae a demo si el gateway no responde. */
export async function getMyPaths(): Promise<MyPathsResponse> {
  try {
    return await apiFetch('me/paths', myPathsResponseSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoMyPaths();
    }
    throw error;
  }
}

/** Plan de estudio semanal generado por DKT+FSRS; cae a demo si el gateway no responde. */
export async function getStudyPlan(): Promise<StudyPlan> {
  try {
    return await apiFetch('me/study-plan', studyPlanSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoStudyPlan();
    }
    throw error;
  }
}
