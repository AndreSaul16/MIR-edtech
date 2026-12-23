import { apiFetch, ApiError } from '@/lib/api/client';
import {
  simulacroStartResponseSchema,
  simulacroAnswerResponseSchema,
  simulacroResultSchema,
  type CatItem,
  type ContentQuota,
  type SimulacroAnswerResponse,
  type SimulacroResult,
  type SimulacroStartResponse,
} from '@/lib/schemas/simulacro';

/**
 * Banco de ítems de demostración para el simulacro CAT. Determinista: mismo orden
 * siempre, permite ejercitar la UI (barra de progreso, cambio de θ) sin backend.
 */
const DEMO_ITEMS: CatItem[] = [
  {
    item_id: '33333333-3333-4333-8333-333333333331',
    specialty: 'Cardiología',
    stem: 'Varón de 68 años con disnea de esfuerzo y edemas. FEVI 30%. ¿Fármaco de primera línea?',
    options: [
      { id: 'a', text: 'Digoxina' },
      { id: 'b', text: 'IECA' },
      { id: 'c', text: 'Amiodarona' },
      { id: 'd', text: 'Verapamilo' },
    ],
  },
  {
    item_id: '33333333-3333-4333-8333-333333333332',
    specialty: 'Neumología',
    stem: 'Paciente EPOC con disnea aguda y acidosis respiratoria. ¿Primera medida?',
    options: [
      { id: 'a', text: 'Oxigenoterapia a alto flujo' },
      { id: 'b', text: 'VMNI (BiPAP)' },
      { id: 'c', text: 'Intubación orotraqueal inmediata' },
      { id: 'd', text: 'Broncodilatadores orales' },
    ],
  },
  {
    item_id: '33333333-3333-4333-8333-333333333333',
    specialty: 'Nefrología',
    stem: 'Causa más frecuente de síndrome nefrótico primario en el adulto:',
    options: [
      { id: 'a', text: 'Cambios mínimos' },
      { id: 'b', text: 'GEFS' },
      { id: 'c', text: 'Nefropatía membranosa' },
      { id: 'd', text: 'Nefropatía IgA' },
    ],
  },
  {
    item_id: '33333333-3333-4333-8333-333333333334',
    specialty: 'Endocrinología',
    stem: 'Diabético tipo 2 con HbA1c 9% y ERC estadio 3. ¿Fármaco de elección junto a metformina?',
    options: [
      { id: 'a', text: 'Sulfonilurea' },
      { id: 'b', text: 'iSGLT2' },
      { id: 'c', text: 'Pioglitazona' },
      { id: 'd', text: 'Insulina NPH' },
    ],
  },
  {
    item_id: '33333333-3333-4333-8333-333333333335',
    specialty: 'Digestivo',
    stem: 'Paciente con hematemesis y antecedente de cirrosis. ¿Manejo inicial?',
    options: [
      { id: 'a', text: 'Somatostatina + endoscopia urgente' },
      { id: 'b', text: 'Omeprazol oral ambulatorio' },
      { id: 'c', text: 'Colonoscopia programada' },
      { id: 'd', text: 'Observación domiciliaria' },
    ],
  },
];

const DEMO_MIN_ITEMS = 5;
const DEMO_SE_THRESHOLD = 0.3;

interface DemoSessionState {
  index: number;
  theta: number;
}

/** Estado en memoria de sesiones demo, indexado por simulacro_id. Se pierde al recargar. */
const demoSessions = new Map<string, DemoSessionState>();

/** Genera un UUID v4 válido incluso si `crypto.randomUUID` no está disponible. */
function generateDemoId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  const hex = Array.from({ length: 12 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `00000000-0000-4000-8000-${hex.padEnd(12, '0')}`;
}

function demoStart(): SimulacroStartResponse {
  const simulacroId = generateDemoId();
  demoSessions.set(simulacroId, { index: 0, theta: 0 });
  return {
    simulacro_id: simulacroId,
    item: DEMO_ITEMS[0] ?? null,
    theta: 0,
    se: 1,
    item_count: 0,
    min_items: DEMO_MIN_ITEMS,
    max_items: DEMO_ITEMS.length,
    se_threshold: DEMO_SE_THRESHOLD,
  };
}

function demoAnswer(simulacroId: string): SimulacroAnswerResponse {
  const state = demoSessions.get(simulacroId) ?? { index: 0, theta: 0 };
  const nextIndex = state.index + 1;
  // Deterministic: cada respuesta reduce el SE y ajusta ligeramente θ.
  const nextTheta = state.theta + (nextIndex % 2 === 0 ? 0.2 : -0.1);
  const se = Math.max(DEMO_SE_THRESHOLD, 1 - nextIndex * 0.18);
  demoSessions.set(simulacroId, { index: nextIndex, theta: nextTheta });

  const stop = nextIndex >= DEMO_ITEMS.length || se <= DEMO_SE_THRESHOLD;
  return {
    theta: nextTheta,
    se,
    item_count: nextIndex,
    stop,
    next_item: stop ? null : (DEMO_ITEMS[nextIndex] ?? null),
  };
}

function demoResult(simulacroId: string): SimulacroResult {
  const state = demoSessions.get(simulacroId) ?? { index: DEMO_MIN_ITEMS, theta: 0.4 };
  const theta = state.theta;
  const se = DEMO_SE_THRESHOLD;
  return {
    simulacro_id: simulacroId,
    status: 'completed',
    theta,
    se,
    ci95: { lower: theta - 1.96 * se, upper: theta + 1.96 * se },
    confidence_band: theta >= 0.5 ? 'Por encima de la media' : theta >= -0.5 ? 'En la media' : 'Por debajo de la media',
    item_count: state.index,
    per_specialty: [
      { specialty: 'Cardiología', item_count: 1, theta: theta + 0.1 },
      { specialty: 'Nefrología', item_count: 1, theta: theta - 0.1 },
    ],
    completed_at: new Date().toISOString(),
  };
}

/** Inicia un simulacro CAT; cae a demo determinista si el gateway no responde. */
export async function startSimulacro(contentQuota?: ContentQuota): Promise<SimulacroStartResponse> {
  try {
    return await apiFetch('simulacro/start', simulacroStartResponseSchema, {
      method: 'POST',
      body: { content_quota: contentQuota },
    });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoStart();
    }
    throw error;
  }
}

/** Envía la respuesta al ítem actual y obtiene el siguiente (o señal de parada). */
export async function answerSimulacro(
  simulacroId: string,
  itemId: string,
  selectedOptionId: string,
): Promise<SimulacroAnswerResponse> {
  try {
    return await apiFetch(`simulacro/${simulacroId}/answer`, simulacroAnswerResponseSchema, {
      method: 'POST',
      body: { item_id: itemId, selected_option: selectedOptionId },
    });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoAnswer(simulacroId);
    }
    throw error;
  }
}

/** Obtiene el resultado final: θ con IC95%, banda de confianza, desglose por especialidad. */
export async function getSimulacroResult(simulacroId: string): Promise<SimulacroResult> {
  try {
    return await apiFetch(`simulacro/${simulacroId}/result`, simulacroResultSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoResult(simulacroId);
    }
    throw error;
  }
}
