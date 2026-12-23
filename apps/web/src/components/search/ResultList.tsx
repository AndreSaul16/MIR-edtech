'use client';

import Link from 'next/link';
import { Compass, FileQuestion, History, Search as SearchIcon, Tag } from 'lucide-react';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import type { ContinueItem, SearchDifficulty, SearchHit, SpecialtyCount } from '@/lib/schemas/search';

const DIFFICULTY_LABEL: Record<SearchDifficulty, string> = {
  easy: 'Fácil',
  medium: 'Media',
  hard: 'Difícil',
};

const DIFFICULTY_VARIANT: Record<SearchDifficulty, 'success' | 'warning' | 'danger'> = {
  easy: 'success',
  medium: 'warning',
  hard: 'danger',
};

export interface ResultListProps {
  query: string;
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  results: SearchHit[] | null;
  total: number;
  specialties: SpecialtyCount[];
  continueItems: ContinueItem[];
  onBrowseSpecialty: (specialty: string) => void;
}

function ResultCard({ hit }: { hit: SearchHit }) {
  return (
    <li>
      <Link
        href={`/study/item/${hit.item_id}`}
        className="block rounded-card focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Card className="transition-colors hover:bg-surface-elevated">
          <div className="flex items-start justify-between gap-3">
            <CardTitle className="text-base">{hit.stem}</CardTitle>
            <Badge variant={DIFFICULTY_VARIANT[hit.difficulty]} className="shrink-0">
              {DIFFICULTY_LABEL[hit.difficulty]}
            </Badge>
          </div>
          <CardDescription className="mt-2 flex flex-wrap items-center gap-2">
            <Badge variant="primary">{hit.specialty}</Badge>
            {hit.source ? <span className="text-xs text-text-muted">{hit.source}</span> : null}
            {hit.tags.slice(0, 3).map((tag) => (
              <span key={tag} className="inline-flex items-center gap-1 text-xs text-text-muted">
                <Tag className="size-3" aria-hidden />
                {tag}
              </span>
            ))}
          </CardDescription>
        </Card>
      </Link>
    </li>
  );
}

export function ResultList({
  query,
  loading,
  error,
  onRetry,
  results,
  total,
  specialties,
  continueItems,
  onBrowseSpecialty,
}: ResultListProps) {
  if (loading) {
    return (
      <div className="flex flex-col gap-3" aria-live="polite" aria-busy="true">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="No se pudo buscar"
        description="Comprueba tu conexión e inténtalo de nuevo."
        onRetry={onRetry}
      />
    );
  }

  const trimmed = query.trim();

  if (trimmed.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        {continueItems.length > 0 ? (
          <div className="flex flex-col gap-2">
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-text">
              <History className="size-4 text-accent" aria-hidden />
              Continúa donde lo dejaste
            </h2>
            <ul className="flex flex-col gap-2">
              {continueItems.map((item) => (
                <li key={item.item_id}>
                  <Link
                    href={`/study/item/${item.item_id}`}
                    className="flex items-center justify-between rounded-button border border-border bg-surface px-4 py-3 text-sm text-text transition-colors hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <span>{item.specialty ?? 'Repaso general'}</span>
                    <FileQuestion className="size-4 text-text-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-text">
            <Compass className="size-4 text-accent" aria-hidden />
            Explorar por especialidad
          </h2>
          {specialties.length === 0 ? (
            <EmptyState
              icon={SearchIcon}
              title="Sin especialidades indexadas"
              description="Aún no hay contenido indexado para explorar. Prueba a buscar directamente."
            />
          ) : (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {specialties.map((s) => (
                <li key={s.specialty}>
                  <button
                    type="button"
                    onClick={() => onBrowseSpecialty(s.specialty)}
                    className="flex w-full items-center justify-between rounded-button border border-border bg-surface px-3 py-2.5 text-left text-sm text-text transition-colors hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <span className="truncate">{s.specialty}</span>
                    <span className="text-xs text-text-muted">{s.count}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  if (!results || results.length === 0) {
    return (
      <EmptyState
        icon={SearchIcon}
        title="Sin resultados"
        description={`No encontramos preguntas para "${trimmed}". Prueba con otros términos o cambia los filtros.`}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-text-muted">{total} resultado{total === 1 ? '' : 's'}</p>
      <ul className="flex flex-col gap-3">
        {results.map((hit) => (
          <ResultCard key={hit.item_id} hit={hit} />
        ))}
      </ul>
    </div>
  );
}
