import type { LearningPathModule } from '@/lib/schemas/paths';
import { Progress } from '@/components/ui/Progress';

export interface PathProgressProps {
  modules: LearningPathModule[];
}

/** Progreso agregado de un itinerario en base a módulos completados. */
export function PathProgress({ modules }: PathProgressProps) {
  const completed = modules.filter((m) => m.completed).length;
  const total = modules.length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-text">Progreso del itinerario</span>
        <span className="text-text-muted">
          {completed} / {total} módulos ({pct}%)
        </span>
      </div>
      <Progress value={pct} label="Progreso del itinerario" />
    </div>
  );
}
