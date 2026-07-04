import type { ZodType } from 'zod';

/** Prefijo del BFF: reenvía al gateway backend adjuntando el JWT desde la cookie. */
const API_BASE = '/api/proxy';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly offline = false,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface RequestOptions {
  /** Header Idempotency-Key para mutaciones seguras ante reintentos. */
  idempotencyKey?: string;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

interface JsonRequestOptions<TBody> extends RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: TBody;
}

/**
 * Fetch base tipado. Valida la respuesta contra un schema Zod y devuelve el tipo inferido.
 * Lanza ApiError en respuestas no-2xx (marcando `offline` en 503 del proxy).
 */
export async function apiFetch<TResponse, TBody = unknown>(
  path: string,
  schema: ZodType<TResponse>,
  options: JsonRequestOptions<TBody> = {},
): Promise<TResponse> {
  const { method = 'GET', body, idempotencyKey, signal, headers = {} } = options;

  const requestHeaders: Record<string, string> = { ...headers };
  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
  }
  if (idempotencyKey) {
    requestHeaders['Idempotency-Key'] = idempotencyKey;
  }

  const response = await fetch(`${API_BASE}/${path.replace(/^\//, '')}`, {
    method,
    headers: requestHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  if (!response.ok) {
    let message = `Error ${response.status}`;
    let offline = response.status === 503;
    try {
      const data: unknown = await response.json();
      if (data && typeof data === 'object') {
        const record = data as Record<string, unknown>;
        if (typeof record.error === 'string') message = record.error;
        if (typeof record.detail === 'string') message = record.detail;
        if (record.offline === true) offline = true;
      }
    } catch {
      // respuesta sin cuerpo JSON
    }
    throw new ApiError(response.status, message, offline);
  }

  const data: unknown = await response.json();
  return schema.parse(data);
}
