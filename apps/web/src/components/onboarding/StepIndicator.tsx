import { Check } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export interface StepIndicatorItem {
  id: string;
  label: string;
}

export interface StepIndicatorProps {
  steps: StepIndicatorItem[];
  activeIndex: number;
  className?: string;
}

/** Indicador de progreso del wizard de onboarding (perfil → objetivo → assessment → listo). */
export function StepIndicator({ steps, activeIndex, className }: StepIndicatorProps) {
  return (
    <ol className={cn('flex items-center gap-2', className)} aria-label="Progreso del onboarding">
      {steps.map((step, index) => {
        const isDone = index < activeIndex;
        const isActive = index === activeIndex;
        return (
          <li key={step.id} className="flex flex-1 items-center gap-2">
            <span
              aria-current={isActive ? 'step' : undefined}
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors',
                isDone && 'bg-accent text-bg',
                isActive && !isDone && 'bg-primary text-primary-foreground',
                !isActive && !isDone && 'bg-surface-elevated text-text-muted',
              )}
            >
              {isDone ? <Check className="size-4" aria-hidden /> : index + 1}
            </span>
            <span
              className={cn(
                'hidden text-sm font-medium sm:inline',
                isActive ? 'text-text' : 'text-text-muted',
              )}
            >
              {step.label}
            </span>
            {index < steps.length - 1 ? (
              <span className={cn('h-px flex-1', isDone ? 'bg-accent' : 'bg-border')} aria-hidden />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
