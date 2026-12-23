'use client';

import { cn } from '@/lib/utils/cn';

const SPECIALTIES = [
  'Cardiología',
  'Neumología',
  'Nefrología',
  'Endocrinología',
  'Digestivo',
  'Neurología',
  'Pediatría',
  'Ginecología',
] as const;

export interface SpecialtyQuotaPickerProps {
  selected: string[];
  onChange: (selected: string[]) => void;
}

/**
 * Selector opcional de especialidades para el content balancing del simulacro.
 * Sin selección, cat-svc aplica cuota balanceada por defecto.
 */
export function SpecialtyQuotaPicker({ selected, onChange }: SpecialtyQuotaPickerProps) {
  function toggle(specialty: string) {
    onChange(
      selected.includes(specialty)
        ? selected.filter((s) => s !== specialty)
        : [...selected, specialty],
    );
  }

  return (
    <div role="group" aria-label="Especialidades a priorizar" className="flex flex-wrap gap-2">
      {SPECIALTIES.map((specialty) => {
        const active = selected.includes(specialty);
        return (
          <button
            key={specialty}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(specialty)}
            className={cn(
              'rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
              'focus-visible:outline-2 focus-visible:outline-accent',
              active
                ? 'border-primary bg-primary/15 text-primary'
                : 'border-border bg-surface text-text-muted hover:bg-surface-elevated',
            )}
          >
            {specialty}
          </button>
        );
      })}
    </div>
  );
}
