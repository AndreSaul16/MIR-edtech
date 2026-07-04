import 'server-only';
import { cookies } from 'next/headers';
import type { ZodType } from 'zod';

const GATEWAY_URL = process.env.GATEWAY_URL || 'http://localhost:8000';

/**
 * Fetch tipado desde Server Components / Route Handlers.
 * Lee el JWT de la cookie HttpOnly y lo adjunta como Bearer al gateway.
 * Devuelve null si no hay sesión o el gateway no responde (degradación offline en cliente).
 */
export async function serverFetch<T>(
  path: string,
  schema: ZodType<T>,
): Promise<T | null> {
  const token = (await cookies()).get('token')?.value;
  if (!token) return null;

  try {
    const response = await fetch(`${GATEWAY_URL}/api/v1/${path.replace(/^\//, '')}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    const parsed = schema.safeParse(data);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
