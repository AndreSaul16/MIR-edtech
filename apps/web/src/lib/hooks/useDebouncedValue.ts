'use client';

import { useEffect, useState } from 'react';

/** Devuelve `value` retrasado `delayMs` ms; útil para inputs de búsqueda antes de disparar fetch. */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timeout);
  }, [value, delayMs]);

  return debounced;
}
