'use client';

import { useEffect, useState } from 'react';
import type { ZodType } from 'zod';
import { apiFetch, ApiError } from '@/lib/api/client';

export interface UseApiState<T> {
  data: T | null;
  error: ApiError | Error | null;
  loading: boolean;
  reload: () => void;
}

/**
 * Hook cliente para GET: envuelve `apiFetch` con estados de loading/error
 * y una función `reload` para reintentar manualmente (patrón ErrorState).
 *
 * Pasa `path = null` para desactivar el fetch (p. ej. mientras se resuelve una dependencia).
 */
export function useApi<T>(path: string | null, schema: ZodType<T>): UseApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | Error | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (path === null) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    apiFetch(path, schema, { signal: controller.signal })
      .then((result) => {
        setData(result);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err : new Error('Error desconocido'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, reloadKey]);

  const reload = () => setReloadKey((key) => key + 1);

  return { data, error, loading, reload };
}
