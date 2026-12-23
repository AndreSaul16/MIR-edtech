import Link from 'next/link';
import { Clock, Layers } from 'lucide-react';
import type { LearningPath } from '@/lib/schemas/paths';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

const DIFFICULTY_LABEL: Record<LearningPath['difficulty'], string> = {
  beginner: 'Básico',
  intermediate: 'Intermedio',
  advanced: 'Avanzado',
};

const DIFFICULTY_VARIANT: Record<LearningPath['difficulty'], 'success' | 'warning' | 'danger'> = {
  beginner: 'success',
  intermediate: 'warning',
  advanced: 'danger',
};

export interface PathCardProps {
  path: LearningPath;
}

/** Tarjeta de itinerario para el catálogo. */
export function PathCard({ path }: PathCardProps) {
  return (
    <Link href={`/paths/${path.id}`} className="block rounded-card focus-visible:outline-2 focus-visible:outline-accent">
      <Card className="flex h-full flex-col gap-3 transition-colors hover:bg-surface-elevated">
        <div className="flex items-start justify-between gap-2">
          <CardTitle>{path.title}</CardTitle>
          {path.enrolled ? <Badge variant="primary">Inscrito</Badge> : null}
        </div>
        <CardDescription>{path.description}</CardDescription>
        <div className="mt-auto flex flex-wrap items-center gap-3 pt-2 text-xs text-text-muted">
          <Badge variant={DIFFICULTY_VARIANT[path.difficulty]}>{DIFFICULTY_LABEL[path.difficulty]}</Badge>
          {path.specialty ? <Badge variant="outline">{path.specialty}</Badge> : null}
          <span className="flex items-center gap-1">
            <Layers className="size-3.5" aria-hidden />
            {path.total_items} ítems
          </span>
          {path.estimated_hours !== undefined ? (
            <span className="flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden />
              {path.estimated_hours}h
            </span>
          ) : null}
        </div>
      </Card>
    </Link>
  );
}
