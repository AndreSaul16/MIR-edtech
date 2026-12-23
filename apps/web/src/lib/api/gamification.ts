import { apiFetch, ApiError } from '@/lib/api/client';
import {
  badgeListSchema,
  personalRecordListSchema,
  streakSchema,
  xpSchema,
  type Badge,
  type PersonalRecord,
  type Streak,
  type Xp,
} from '@/lib/schemas/gamification';

function demoBadges(): Badge[] {
  return [
    {
      id: '10000000-0000-4000-8000-000000000001',
      code: 'streak_7',
      name: 'Constancia · 7 días',
      description: 'Estudiaste 7 días seguidos.',
      category: 'constancy',
      earned: true,
      earned_at: '2026-06-20T09:00:00.000Z',
    },
    {
      id: '10000000-0000-4000-8000-000000000002',
      code: 'streak_30',
      name: 'Constancia · 30 días',
      description: 'Estudiaste 30 días seguidos.',
      category: 'constancy',
      earned: false,
      earned_at: null,
      progress: 0.6,
    },
    {
      id: '10000000-0000-4000-8000-000000000003',
      code: 'mastery_cardio',
      name: 'Dominio · Cardiología',
      description: 'Alcanzaste p_mastery ≥ 0.8 en Cardiología.',
      category: 'mastery',
      earned: false,
      earned_at: null,
      progress: 0.72,
    },
    {
      id: '10000000-0000-4000-8000-000000000004',
      code: 'first_simulacro',
      name: 'Primer simulacro',
      description: 'Completaste tu primer simulacro adaptativo.',
      category: 'simulacro',
      earned: true,
      earned_at: '2026-05-02T18:30:00.000Z',
    },
    {
      id: '10000000-0000-4000-8000-000000000005',
      code: 'helper_5',
      name: 'Ayuda a la comunidad',
      description: '5 respuestas aceptadas en el foro.',
      category: 'community',
      earned: false,
      earned_at: null,
      progress: 0.2,
    },
  ];
}

function demoStreak(): Streak {
  return {
    current_days: 12,
    longest_days: 30,
    freeze_available: true,
    freeze_auto_applied: false,
    last_active_date: new Date().toISOString().slice(0, 10),
  };
}

function demoXp(): Xp {
  return {
    total_xp: 2380,
    level: 6,
    xp_into_level: 380,
    xp_for_next_level: 500,
    recent_gains: [
      { amount: 50, reason: 'Simulacro completado', date: '2026-07-03T20:15:00.000Z' },
      { amount: 10, reason: 'Tarjeta repasada', date: '2026-07-03T19:40:00.000Z' },
      { amount: 15, reason: 'Respuesta aceptada en foro', date: '2026-07-02T11:05:00.000Z' },
    ],
  };
}

function demoRecords(): PersonalRecord[] {
  return [
    {
      id: '20000000-0000-4000-8000-000000000001',
      type: 'streak_record',
      label: 'Nueva racha récord: 12 días seguidos',
      value: 12,
      previous_best: 10,
      achieved_at: new Date().toISOString(),
    },
  ];
}

/** Badges/logros (RF-37): constancia, dominio, comunidad, simulacro. */
export async function getBadges(): Promise<Badge[]> {
  try {
    return await apiFetch('me/badges', badgeListSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) return demoBadges();
    throw error;
  }
}

/** Streak diaria con freeze (RF-38). */
export async function getStreak(): Promise<Streak> {
  try {
    return await apiFetch('me/streak', streakSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) return demoStreak();
    throw error;
  }
}

/**
 * Congela la racha de hoy (1 freeze/día). Endpoint asumido por analogía con
 * GET /me/streak — no documentado explícitamente en sdd-design.md.
 */
export async function freezeStreak(): Promise<Streak> {
  try {
    return await apiFetch('me/streak/freeze', streakSchema, {
      method: 'POST',
      idempotencyKey: `freeze-${new Date().toISOString().slice(0, 10)}`,
    });
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      const current = demoStreak();
      return { ...current, freeze_available: false };
    }
    throw error;
  }
}

/**
 * XP y nivel (RF-41, RF-42). Endpoint GET /me/xp asumido por analogía con
 * GET /me/streak y GET /me/badges (mismo servicio, tabla user_xp/xp_log) —
 * no aparece listado explícitamente en sdd-design.md.
 */
export async function getXp(): Promise<Xp> {
  try {
    return await apiFetch('me/xp', xpSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) return demoXp();
    throw error;
  }
}

/**
 * Récords personales recientes (auto-comparación, ADR-010, tabla user_records).
 * Endpoint GET /me/records asumido igual que /me/xp.
 */
export async function getRecords(): Promise<PersonalRecord[]> {
  try {
    return await apiFetch('me/records', personalRecordListSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) return demoRecords();
    throw error;
  }
}
