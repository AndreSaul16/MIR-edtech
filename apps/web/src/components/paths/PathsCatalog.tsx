'use client';

import { useEffect, useState } from 'react';
import { Route } from 'lucide-react';
import { listPaths } from '@/lib/api/paths';
import type { PathsListResponse, PathDifficulty } from '@/lib/schemas/paths';
import { PathCard } from './PathCard';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';

const DIFFICULTY_OPTIONS = [
  { value: 'all', label: 'Todos' },
  { value: 'beginner', label: 'Básico' },
  { value: 'intermediate', label: 'Intermedio' },
  { value: 'advanced', label: 'Avanzado' },
];

export interface PathsCatalogProps {
  /** Catálogo inicial hidratado por el Server Component (null si sin sesión/offline). */
  initialData: PathsListResponse | null;
}

/** Catálogo de itinerarios con filtro por dificultad. Refetch client-side con fallback demo. */
export function PathsCatalog({ initialData }: PathsCatalogProps) {
  const [difficulty, setDifficulty] = useState('all');
  const [data, setData] = useState<PathsListResponse | null>(initialData);
  const [loading, setLoading] = useState(initialData === null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    // Si el filtro es "todos" y ya hay datos hidratados desde el servidor, evita refetch.
    if (difficulty === 'all' && initialData && reloadKey === 0) {
      setData(initialData);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    listPaths(difficulty === 'all' ? undefined : { difficulty: difficulty as PathDifficulty })
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {
        if (active) setError('No se pudieron cargar los itinerarios.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficulty, reloadKey]);

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl
        options={DIFFICULTY_OPTIONS}
        value={difficulty}
        onChange={setDifficulty}
        ariaLabel="Filtrar por dificultad"
      />

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : error ? (
        <ErrorState description={error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState
          icon={Route}
          title="Sin itinerarios"
          description="No hay itinerarios disponibles con este filtro."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {data.data.map((path) => (
            <PathCard key={path.id} path={path} />
          ))}
        </div>
      )}
    </div>
  );
}
