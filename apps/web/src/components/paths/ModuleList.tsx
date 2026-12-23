import { CheckCircle2, Circle, Lock } from 'lucide-react';
import type { LearningPathModule } from '@/lib/schemas/paths';
import { cn } from '@/lib/utils/cn';

export interface ModuleListProps {
  modules: LearningPathModule[];
  currentModuleId?: string | null;
}

/** Lista de módulos secuenciales de un itinerario, con prerrequisitos y progreso. */
export function ModuleList({ modules, currentModuleId }: ModuleListProps) {
  return (
    <ol className="flex flex-col gap-2">
      {modules.map((module, index) => {
        const locked =
          !module.completed &&
          module.prerequisite_module_id !== null &&
          module.prerequisite_module_id !== undefined &&
          !modules.find((m) => m.id === module.prerequisite_module_id)?.completed;
        const isCurrent = module.id === currentModuleId;

        return (
          <li
            key={module.id}
            className={cn(
              'flex items-start gap-3 rounded-card border p-4',
              isCurrent ? 'border-primary bg-primary/5' : 'border-border bg-surface',
            )}
          >
            <span className="mt-0.5 shrink-0 text-text-muted">
              {module.completed ? (
                <CheckCircle2 className="size-5 text-success" aria-hidden />
              ) : locked ? (
                <Lock className="size-5" aria-hidden />
              ) : (
                <Circle className="size-5" aria-hidden />
              )}
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-text">
                {index + 1}. {module.title}
              </span>
              {module.description ? (
                <span className="text-sm text-text-muted">{module.description}</span>
              ) : null}
              <span className="text-xs text-text-muted">{module.item_count} ítems</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
