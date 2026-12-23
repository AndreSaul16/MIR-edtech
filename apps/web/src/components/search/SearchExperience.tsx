'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/stores/authStore';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { browseSpecialties, getContinueItems, searchItems, suggestItems } from '@/lib/api/search';
import type { ContinueItem, SearchDifficulty, SearchHit, Suggestion, SpecialtyCount } from '@/lib/schemas/search';
import { SearchBar } from './SearchBar';
import { SpecialtyFilter } from './SpecialtyFilter';
import { ResultList } from './ResultList';

/**
 * Orquestador cliente de la pantalla de búsqueda: mantiene el término, filtros y
 * resultados en estado local (sin URL state, siguiendo el patrón ya usado por
 * TutorChatContainer/TutorChat para pantallas puramente interactivas).
 */
export function SearchExperience() {
  const email = useAuthStore((s) => s.user?.email);

  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 350);
  const [specialty, setSpecialty] = useState('');
  const [difficulty, setDifficulty] = useState<SearchDifficulty | ''>('');

  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [specialties, setSpecialties] = useState<SpecialtyCount[]>([]);
  const [continueItems, setContinueItems] = useState<ContinueItem[]>([]);

  const [results, setResults] = useState<SearchHit[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Especialidades para el browse + filtros (una vez).
  useEffect(() => {
    browseSpecialties()
      .then(setSpecialties)
      .catch(() => setSpecialties([]));
  }, []);

  // "Continúa donde lo dejaste" (una vez, requiere identificador de usuario).
  useEffect(() => {
    if (!email) return;
    getContinueItems(email)
      .then(setContinueItems)
      .catch(() => setContinueItems([]));
  }, [email]);

  // Autocompletado ligero mientras se escribe.
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length === 0) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    suggestItems(trimmed)
      .then((res) => {
        if (!cancelled) setSuggestions(res.suggestions);
      })
      .catch(() => {
        if (!cancelled) setSuggestions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [query]);

  // Búsqueda principal: dispara con el término debounced y los filtros.
  useEffect(() => {
    const trimmed = debouncedQuery.trim();
    if (trimmed.length === 0) {
      setResults(null);
      setTotal(0);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    searchItems({ q: trimmed, specialty: specialty || undefined, difficulty: difficulty || undefined })
      .then((res) => {
        if (cancelled) return;
        setResults(res.results);
        setTotal(res.total);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err : new Error('Error desconocido'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQuery, specialty, difficulty, reloadKey]);

  return (
    <div className="flex flex-col gap-6">
      <SearchBar
        value={query}
        onChange={setQuery}
        suggestions={suggestions}
        onSelectSuggestion={(text) => setQuery(text)}
      />

      <SpecialtyFilter
        specialties={specialties}
        specialty={specialty}
        difficulty={difficulty}
        onSpecialtyChange={setSpecialty}
        onDifficultyChange={setDifficulty}
      />

      <ResultList
        query={debouncedQuery}
        loading={loading}
        error={error}
        onRetry={() => setReloadKey((k) => k + 1)}
        results={results}
        total={total}
        specialties={specialties}
        continueItems={continueItems}
        onBrowseSpecialty={(s) => setSpecialty(s)}
      />
    </div>
  );
}
