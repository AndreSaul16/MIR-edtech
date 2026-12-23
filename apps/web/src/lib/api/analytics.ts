import { apiFetch, ApiError } from '@/lib/api/client';
import {
  analyticsDashboardSchema,
  evolutionTimelineSchema,
  knowledgeMapSchema,
  weeklyReportSchema,
  type ActivityDay,
  type ActivityLevel,
  type AnalyticsDashboard,
  type EvolutionTimelineData,
  type KnowledgeMap,
  type MasteryTrendPoint,
  type SpecialtyTime,
  type WeeklyReport,
} from '@/lib/schemas/analytics';

/** Especialidades MIR usadas para sintetizar datos de demostración deterministas. */
const DEMO_SPECIALTIES = [
  'Cardiología',
  'Nefrología',
  'Neumología',
  'Digestivo',
  'Endocrino',
  'Neurología',
  'Traumatología',
  'Psiquiatría',
];

/** Hash simple y determinista (misma cadena → mismo número siempre). No es aleatorio real. */
function hashSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function demoHeatmap(): ActivityDay[] {
  const days: ActivityDay[] = [];
  const today = new Date();
  for (let i = 83; i >= 0; i -= 1) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    const key = isoDate(date);
    const seed = hashSeed(key) % 100;
    // ~30% días sin actividad, el resto con intensidad creciente determinista.
    const level = (seed < 30 ? 0 : Math.min(4, 1 + Math.floor((seed - 30) / 18))) as ActivityLevel;
    const minutes = level === 0 ? 0 : level * 12 + (seed % 7);
    days.push({ date: key, minutes, level });
  }
  return days;
}

function demoMasteryTrend(): MasteryTrendPoint[] {
  const today = new Date();
  const points: MasteryTrendPoint[] = [];
  for (const specialty of DEMO_SPECIALTIES.slice(0, 4)) {
    const base = 0.3 + (hashSeed(specialty) % 30) / 100;
    for (let week = 7; week >= 0; week -= 1) {
      const date = new Date(today);
      date.setDate(date.getDate() - week * 7);
      const growth = ((7 - week) * (hashSeed(`${specialty}-${week}`) % 5)) / 100;
      points.push({
        date: isoDate(date),
        specialty,
        p_mastery: Math.min(0.95, Number((base + growth).toFixed(2))),
      });
    }
  }
  return points;
}

function demoSpecialtyTime(): SpecialtyTime[] {
  const raw = DEMO_SPECIALTIES.map((specialty) => 60 + (hashSeed(specialty) % 180));
  const total = raw.reduce((sum, minutes) => sum + minutes, 0);
  return DEMO_SPECIALTIES.map((specialty, index) => ({
    specialty,
    minutes: raw[index] ?? 0,
    pct: Number(((raw[index] ?? 0) / total).toFixed(3)),
  }));
}

function demoDashboard(): AnalyticsDashboard {
  return {
    study_time_total_minutes: 5820,
    study_time_week_minutes: 340,
    study_time_month_minutes: 1480,
    accuracy_rate: 0.71,
    retention_rate: 0.86,
    avg_response_time_ms: 18400,
    heatmap: demoHeatmap(),
    mastery_trend: demoMasteryTrend(),
    specialty_time: demoSpecialtyTime(),
    prediction: {
      estimated_score: 162,
      lower_bound: 148,
      upper_bound: 176,
      max_score: 200,
      theta: 0.62,
      message: 'Si mantienes este ritmo, tu proyección para la convocatoria es de ~162 netas.',
    },
  };
}

function demoWeeklyReport(): WeeklyReport {
  const today = new Date();
  const weekStart = new Date(today);
  weekStart.setDate(weekStart.getDate() - 6);
  return {
    week_start: isoDate(weekStart),
    week_end: isoDate(today),
    study_time_minutes: 340,
    study_time_delta_minutes: 45,
    accuracy_rate: 0.73,
    accuracy_delta: 0.04,
    cards_reviewed: 512,
    cards_reviewed_delta: 68,
    specialties_improved: [
      { specialty: 'Cardiología', delta_p_mastery: 0.06 },
      { specialty: 'Nefrología', delta_p_mastery: 0.03 },
    ],
    highlights: [
      'Completaste 4 sesiones de repaso consecutivas.',
      'Tu precisión en Cardiología subió 6 puntos.',
      'Redujiste tu tiempo medio de respuesta un 8%.',
    ],
  };
}

function demoEvolutionTimeline(): EvolutionTimelineData {
  const today = new Date();
  const snapshots: EvolutionTimelineData = [];
  for (let week = 11; week >= 0; week -= 1) {
    const date = new Date(today);
    date.setDate(date.getDate() - week * 7);
    const progress = 11 - week;
    const seed = hashSeed(isoDate(date)) % 5;
    snapshots.push({
      date: isoDate(date),
      theta: Number((-0.4 + progress * 0.08 + seed / 100).toFixed(2)),
      avg_p_mastery: Number(Math.min(0.9, 0.25 + progress * 0.045).toFixed(2)),
      xp_total: 120 * progress + seed * 10,
      milestone: progress === 6 ? 'Primer simulacro completo' : progress === 11 ? 'Racha de 30 días' : null,
    });
  }
  return snapshots;
}

function demoKnowledgeMap(): KnowledgeMap {
  return DEMO_SPECIALTIES.map((specialty, index) => {
    const seed = hashSeed(specialty) % 100;
    const observations = index < 2 ? 8 : 30 + (seed % 90);
    return {
      specialty_id: `00000000-0000-4000-8000-0000000000${(index + 10).toString(16).padStart(2, '0')}`,
      specialty,
      p_mastery: observations < 20 ? 0.2 + seed / 300 : Number((0.35 + seed / 130).toFixed(2)),
      observations,
      status: observations < 20 ? 'insufficient_data' : 'tracking',
      trend: Number((((seed % 21) - 10) / 100).toFixed(2)),
    };
  });
}

/** Dashboard "Tu evolución" (RF-79, RF-81, RF-82); cae a demo si el gateway no responde. */
export async function getAnalyticsDashboard(): Promise<AnalyticsDashboard> {
  try {
    return await apiFetch('analytics/dashboard', analyticsDashboardSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) return demoDashboard();
    throw error;
  }
}

/** Reporte semanal automático (RF-83): delta vs semana anterior, sin comparar con cohorte. */
export async function getWeeklyReport(): Promise<WeeklyReport> {
  try {
    return await apiFetch('analytics/weekly-report', weeklyReportSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) return demoWeeklyReport();
    throw error;
  }
}

/** "Tu viaje MIR": snapshots de evolución (theta, p_mastery media, XP) a lo largo del tiempo. */
export async function getEvolutionTimeline(): Promise<EvolutionTimelineData> {
  try {
    return await apiFetch('me/evolution', evolutionTimelineSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) return demoEvolutionTimeline();
    throw error;
  }
}

/** Mapa de conocimiento DKT/BKT por especialidad (dkt-svc, consumido desde este dominio). */
export async function getKnowledgeMap(): Promise<KnowledgeMap> {
  try {
    return await apiFetch('knowledge-map', knowledgeMapSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) return demoKnowledgeMap();
    throw error;
  }
}
