import { apiFetch, ApiError } from '@/lib/api/client';
import { examSessionSchema, type ExamMode, type ExamSession } from '@/lib/schemas/exam';

/**
 * Sesión de demostración usada como fallback cuando el gateway no está disponible
 * (p. ej. dev sin backend). Permite ejercitar la UI de examen sin red.
 */
function demoSession(mode: ExamMode): ExamSession {
  return {
    session_id: '00000000-0000-4000-8000-000000000000',
    mode,
    questions: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        specialty: 'Cardiología',
        stem: '¿Cuál es el fármaco de primera línea en la insuficiencia cardíaca con FEVI reducida?',
        options: [
          { id: 'a', text: 'Digoxina' },
          { id: 'b', text: 'IECA (p. ej. enalapril)' },
          { id: 'c', text: 'Amiodarona' },
          { id: 'd', text: 'Verapamilo' },
        ],
        correct_option_id: 'b',
        explanation:
          'Los IECA reducen mortalidad en IC-FEr y son pilar del tratamiento junto a betabloqueantes y ARM.',
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        specialty: 'Nefrología',
        stem: 'La causa más frecuente de síndrome nefrótico en el adulto es:',
        options: [
          { id: 'a', text: 'Nefropatía por cambios mínimos' },
          { id: 'b', text: 'Glomeruloesclerosis focal y segmentaria' },
          { id: 'c', text: 'Nefropatía membranosa' },
          { id: 'd', text: 'Nefropatía IgA' },
        ],
        correct_option_id: 'c',
        explanation:
          'La nefropatía membranosa es la causa más frecuente de síndrome nefrótico primario en adultos.',
      },
    ],
  };
}

/** Inicia una sesión de examen en el modo indicado; cae a demo si el gateway no responde. */
export async function startExamSession(mode: ExamMode): Promise<ExamSession> {
  try {
    return await apiFetch('exam/session', examSessionSchema, {
      method: 'POST',
      body: { mode },
    });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoSession(mode);
    }
    throw error;
  }
}
