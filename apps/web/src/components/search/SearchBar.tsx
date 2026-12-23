'use client';

import { useId, useState } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { Suggestion } from '@/lib/schemas/search';

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  suggestions: Suggestion[];
  onSelectSuggestion: (text: string) => void;
}

/** Input de búsqueda con dropdown de autocompletado accesible (combobox simplificado). */
export function SearchBar({ value, onChange, suggestions, onSelectSuggestion }: SearchBarProps) {
  const [focused, setFocused] = useState(false);
  const listId = useId();
  const showSuggestions = focused && value.trim().length > 0 && suggestions.length > 0;

  return (
    <div className="relative">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-text-muted"
          aria-hidden
        />
        <input
          role="combobox"
          aria-expanded={showSuggestions}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label="Buscar preguntas, temas o especialidades"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          placeholder="Busca por especialidad, concepto o pregunta…"
          className="h-12 w-full rounded-button border border-border bg-surface-elevated pl-11 pr-11 text-text placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-accent"
        />
        {value.length > 0 ? (
          <button
            type="button"
            aria-label="Limpiar búsqueda"
            onClick={() => onChange('')}
            className="absolute right-3 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-text-muted hover:bg-surface hover:text-text"
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>

      {showSuggestions ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-10 mt-1 w-full overflow-hidden rounded-button border border-border bg-surface-elevated shadow-lg"
        >
          {suggestions.map((s) => (
            <li key={s.item_id} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onSelectSuggestion(s.text)}
                className={cn(
                  'block w-full truncate px-4 py-2.5 text-left text-sm text-text',
                  'hover:bg-surface',
                )}
              >
                {s.text}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
