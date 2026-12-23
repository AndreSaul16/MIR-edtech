'use client';

import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import type { SearchDifficulty, SpecialtyCount } from '@/lib/schemas/search';

const DIFFICULTY_OPTIONS = [
  { value: '', label: 'Todas' },
  { value: 'easy', label: 'Fácil' },
  { value: 'medium', label: 'Media' },
  { value: 'hard', label: 'Difícil' },
];

export interface SpecialtyFilterProps {
  specialties: SpecialtyCount[];
  specialty: string;
  difficulty: SearchDifficulty | '';
  onSpecialtyChange: (specialty: string) => void;
  onDifficultyChange: (difficulty: SearchDifficulty | '') => void;
}

/** Filtros de búsqueda: especialidad (select con conteo) y dificultad (segmented control). */
export function SpecialtyFilter({
  specialties,
  specialty,
  difficulty,
  onSpecialtyChange,
  onDifficultyChange,
}: SpecialtyFilterProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <Select
        label="Especialidad"
        value={specialty}
        onChange={(e) => onSpecialtyChange(e.target.value)}
        className="sm:w-64"
        options={[
          { value: '', label: 'Todas las especialidades' },
          ...specialties.map((s) => ({ value: s.specialty, label: `${s.specialty} (${s.count})` })),
        ]}
      />

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-text">Dificultad</span>
        <SegmentedControl
          ariaLabel="Filtrar por dificultad"
          options={DIFFICULTY_OPTIONS}
          value={difficulty}
          onChange={(value) => onDifficultyChange(value as SearchDifficulty | '')}
        />
      </div>
    </div>
  );
}
