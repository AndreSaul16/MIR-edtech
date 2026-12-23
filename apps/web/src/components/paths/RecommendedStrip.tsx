'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { getNextRecommendations } from '@/lib/api/recommendation';
import type { RecommendedPath } from '@/lib/schemas/recommendation';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';

/** "Qué estudiar después": itinerarios recomendados por gaps DKT y filtrado colaborativo. */
export function RecommendedStrip() {
  const [paths, setPaths] = useState<RecommendedPath[] | null>(null);

  useEffect(() => {
    let active = true;
    getNextRecommendations()
      .then((res) => {
        if (active) setPaths(res.paths);
      })
      .catch(() => {
        if (active) setPaths([]);
      });
    return () => {
      active = false;
    };
  }, []);

  if (paths === null) {
    return <Skeleton className="h-20" />;
  }

  if (paths.length === 0) return null;

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle className="flex items-center gap-2">
        <Sparkles className="size-5 text-accent" aria-hidden />
        Recomendado para ti
      </CardTitle>
      <CardDescription>Basado en tus gaps de conocimiento y tu progreso reciente.</CardDescription>
      <ul className="flex flex-col gap-2">
        {paths.map((rec) => (
          <li key={rec.path_id}>
            <Link
              href={`/paths/${rec.path_id}`}
              className="flex items-center justify-between rounded-button border border-border bg-surface px-4 py-2 text-sm text-text transition-colors hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span>{rec.reason}</span>
              <span className="text-text-muted">Ver itinerario →</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
