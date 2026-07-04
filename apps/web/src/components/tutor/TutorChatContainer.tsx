'use client';

import { useAuthStore } from '@/stores/authStore';
import { TutorChat } from './TutorChat';

/**
 * Envoltorio cliente: resuelve el identificador de usuario desde el authStore.
 * tutor-svc guarda `user_id` como cadena arbitraria (no FK), así que el email
 * del usuario autenticado es un identificador estable y suficiente para la
 * conversación.
 */
export function TutorChatContainer() {
  const email = useAuthStore((s) => s.user?.email);
  return <TutorChat userId={email ?? 'anonymous'} />;
}
