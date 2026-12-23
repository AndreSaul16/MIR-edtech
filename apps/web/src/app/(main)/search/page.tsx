import type { Metadata } from 'next';
import { Search } from 'lucide-react';
import { SearchExperience } from '@/components/search/SearchExperience';

export const metadata: Metadata = { title: 'Buscar' };

export default function SearchPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-text">
          <Search className="size-6 text-primary" aria-hidden />
          Buscar
        </h1>
        <p className="text-text-muted">
          Encuentra preguntas por especialidad, dificultad o concepto, o continúa donde lo
          dejaste.
        </p>
      </div>

      <SearchExperience />
    </div>
  );
}
