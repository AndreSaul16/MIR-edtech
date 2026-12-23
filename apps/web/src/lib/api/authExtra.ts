import { apiFetch, ApiError } from '@/lib/api/client';
import { z } from 'zod';

const sentSchema = z.object({ sent: z.literal(true) });
const resetSchema = z.object({ reset: z.literal(true) });
const oauthTokensSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number().int().positive(),
});
export type OAuthTokens = z.infer<typeof oauthTokensSchema>;

/**
 * POST /auth/password/reset-request — siempre resuelve "sent: true" (no revela si el email
 * existe). Sin fallback offline explícito: si el gateway no responde, propagamos el error para
 * que la UI muestre el estado degradado (no queremos fingir un envío de email que no ocurrió).
 */
export async function requestPasswordReset(email: string): Promise<boolean> {
  const response = await apiFetch('auth/password/reset-request', sentSchema, {
    method: 'POST',
    body: { email },
  });
  return response.sent;
}

/** POST /auth/password/reset — token de un solo uso (expira en 1h). */
export async function resetPassword(token: string, newPassword: string): Promise<boolean> {
  const response = await apiFetch('auth/password/reset', resetSchema, {
    method: 'POST',
    body: { token, new_password: newPassword },
  });
  return response.reset;
}

/**
 * POST /auth/oauth/{provider} — intercambia el código/id_token del proveedor por tokens.
 *
 * Limitación conocida: esta función solo puede llamarse desde un Client Component vía el
 * proxy BFF (`/api/proxy`), que no persiste el `access_token` como cookie httpOnly (eso solo
 * lo hace `/api/auth/login`, fuera de la whitelist de este dominio). El resultado se expone
 * para que la página de callback pueda mostrar éxito/errror; el establecimiento de sesión
 * persistente con cookie httpOnly requeriría una ruta BFF equivalente a `/api/auth/login` para
 * OAuth (pendiente, ver `pending` en el reporte de esta tarea).
 */
export async function exchangeOAuthCode(
  provider: string,
  payload: Record<string, string>,
): Promise<OAuthTokens> {
  return apiFetch(`auth/oauth/${provider}`, oauthTokensSchema, { method: 'POST', body: payload });
}

export { ApiError };
