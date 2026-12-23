import { apiFetch, ApiError } from '@/lib/api/client';
import {
  profileSchema,
  profileResponseSchema,
  badgesResponseSchema,
  notificationPreferencesResponseSchema,
  type Profile,
  type ProfilePatch,
  type BadgesResponse,
  type NotificationPreferences,
  type NotificationPreferencesPatch,
} from '@/lib/schemas/account';

const DEFAULT_CHANNEL_PREF = { push: true, email: false, in_app: true };

/** Preferencias de notificación por defecto (coherentes con el esquema de notification-svc). */
function demoNotificationPreferences(): NotificationPreferences {
  return {
    review_due: { push: true, email: false, in_app: true },
    streak_danger: { push: true, email: false, in_app: true },
    forum_reply: { push: false, email: false, in_app: true },
    badge_earned: { push: true, email: false, in_app: true },
    group_invite: { push: true, email: true, in_app: true },
    weekly_summary: { push: false, email: true, in_app: true },
    improvement_detected: { push: true, email: false, in_app: true },
    record_broken: { push: true, email: false, in_app: true },
    quiet_hours_start: null,
    quiet_hours_end: null,
  };
}

function demoProfile(): Profile {
  return {
    display_name: 'Opositor MIR',
    bio: null,
    target_specialty: null,
    exam_year: null,
    show_badges: true,
    show_streak: true,
    show_specialties: true,
    show_bio: true,
    is_public: false,
  };
}

function demoBadges(): BadgesResponse {
  return {
    earned: [],
    available: [
      {
        id: '00000000-0000-4000-8000-000000000101',
        code: 'streak_7',
        name: 'Constancia 7 días',
        description: 'Estudia 7 días seguidos.',
        icon_url: null,
        category: 'streak',
        progress: 0,
      },
      {
        id: '00000000-0000-4000-8000-000000000102',
        code: 'community_helper_50',
        name: 'Ayuda a la comunidad',
        description: 'Responde 50 preguntas en el foro.',
        icon_url: null,
        category: 'community',
        progress: 0,
      },
    ],
  };
}

/** GET /me/profile — cae a un perfil de demo si el gateway no responde. */
export async function getMyProfile(): Promise<Profile> {
  try {
    return await apiFetch('me/profile', profileSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) return demoProfile();
    throw error;
  }
}

/** PATCH /me/profile */
export async function updateProfile(patch: ProfilePatch): Promise<Profile> {
  try {
    const response = await apiFetch('me/profile', profileResponseSchema, {
      method: 'PATCH',
      body: patch,
    });
    return response.profile;
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return { ...demoProfile(), ...patch };
    }
    throw error;
  }
}

/** GET /me/badges — cae a un catálogo de demo (sin badges ganados aún) si el gateway no responde. */
export async function getMyBadges(): Promise<BadgesResponse> {
  try {
    return await apiFetch('me/badges', badgesResponseSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) return demoBadges();
    throw error;
  }
}

/** GET /notifications/preferences */
export async function getNotificationPreferences(): Promise<NotificationPreferences> {
  try {
    const response = await apiFetch(
      'notifications/preferences',
      notificationPreferencesResponseSchema,
    );
    return response.preferences;
  } catch (error) {
    if (error instanceof ApiError && error.offline) return demoNotificationPreferences();
    throw error;
  }
}

/** PATCH /notifications/preferences */
export async function updateNotificationPreferences(
  patch: NotificationPreferencesPatch,
): Promise<NotificationPreferences> {
  try {
    const response = await apiFetch<{ preferences: NotificationPreferences }, NotificationPreferencesPatch>(
      'notifications/preferences',
      notificationPreferencesResponseSchema,
      { method: 'PATCH', body: patch },
    );
    return response.preferences;
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      const base = demoNotificationPreferences();
      return {
        ...base,
        ...patch,
        review_due: { ...DEFAULT_CHANNEL_PREF, ...base.review_due, ...patch.review_due },
        streak_danger: { ...DEFAULT_CHANNEL_PREF, ...base.streak_danger, ...patch.streak_danger },
        forum_reply: { ...DEFAULT_CHANNEL_PREF, ...base.forum_reply, ...patch.forum_reply },
        badge_earned: { ...DEFAULT_CHANNEL_PREF, ...base.badge_earned, ...patch.badge_earned },
        group_invite: { ...DEFAULT_CHANNEL_PREF, ...base.group_invite, ...patch.group_invite },
        weekly_summary: { ...DEFAULT_CHANNEL_PREF, ...base.weekly_summary, ...patch.weekly_summary },
        improvement_detected: {
          ...DEFAULT_CHANNEL_PREF,
          ...base.improvement_detected,
          ...patch.improvement_detected,
        },
        record_broken: { ...DEFAULT_CHANNEL_PREF, ...base.record_broken, ...patch.record_broken },
      };
    }
    throw error;
  }
}
