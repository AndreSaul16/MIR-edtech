import { apiFetch, ApiError } from '@/lib/api/client';
import {
  continueItemSchema,
  searchResponseSchema,
  specialtyCountSchema,
  suggestResponseSchema,
  type ContinueItem,
  type SearchDifficulty,
  type SearchResponse,
  type SpecialtyCount,
  type SuggestResponse,
} from '@/lib/schemas/search';
import { z } from 'zod';

export interface SearchParams {
  q: string;
  specialty?: string;
  difficulty?: SearchDifficulty | '';
  limit?: number;
}

/** Banco de demostración determinista: coherente con el resto de fallbacks (exam.ts, TutorChat). */
const DEMO_HITS: SearchResponse['results'] = [
  {
    item_id: '33333333-3333-4333-8333-333333333333',
    specialty: 'Cardiología',
    difficulty: 'medium',
    source: 'MIR-2022',
    stem: '¿Cuál es el fármaco de primera línea en la insuficiencia cardíaca con FEVI reducida?',
    tags: ['farmacología', 'insuficiencia_cardiaca'],
    score: 0.92,
  },
  {
    item_id: '44444444-4444-4444-8444-444444444444',
    specialty: 'Nefrología',
    difficulty: 'hard',
    source: 'MIR-2021',
    stem: 'La causa más frecuente de síndrome nefrótico en el adulto es:',
    tags: ['glomerulopatias'],
    score: 0.81,
  },
  {
    item_id: '55555555-5555-4555-8555-555555555555',
    specialty: 'Cardiología',
    difficulty: 'easy',
    source: 'MIR-2020',
    stem: 'ECG con elevación del ST en cara inferior sugiere oclusión de:',
    tags: ['ecg', 'sca'],
    score: 0.74,
  },
];

function demoSearch(q: string, specialty?: string, difficulty?: string): SearchResponse {
  const needle = q.trim().toLowerCase();
  const results = DEMO_HITS.filter((hit) => {
    const matchesQuery =
      needle.length === 0 ||
      hit.stem.toLowerCase().includes(needle) ||
      hit.specialty.toLowerCase().includes(needle) ||
      hit.tags.some((tag) => tag.includes(needle));
    const matchesSpecialty = !specialty || hit.specialty === specialty;
    const matchesDifficulty = !difficulty || hit.difficulty === difficulty;
    return matchesQuery && matchesSpecialty && matchesDifficulty;
  });
  return { query: q, total: results.length, results };
}

function demoSuggestions(q: string): SuggestResponse {
  const needle = q.trim().toLowerCase();
  const suggestions = DEMO_HITS.filter((hit) => hit.stem.toLowerCase().includes(needle)).map(
    (hit) => ({ text: hit.stem, item_id: hit.item_id }),
  );
  return { query: q, suggestions };
}

function demoSpecialties(): SpecialtyCount[] {
  return [
    { specialty: 'Cardiología', count: 128 },
    { specialty: 'Nefrología', count: 64 },
    { specialty: 'Neumología', count: 57 },
    { specialty: 'Digestivo', count: 49 },
  ];
}

function demoContinue(): ContinueItem[] {
  return [
    {
      item_id: '33333333-3333-4333-8333-333333333333',
      specialty: 'Cardiología',
      last_seen_at: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(),
    },
  ];
}

/** Búsqueda full-text (search-svc). Cae a un banco demo determinista si el gateway no responde. */
export async function searchItems({
  q,
  specialty,
  difficulty,
  limit = 20,
}: SearchParams): Promise<SearchResponse> {
  const params = new URLSearchParams({ q, limit: String(limit) });
  if (specialty) params.set('specialty', specialty);
  if (difficulty) params.set('difficulty', difficulty);

  try {
    return await apiFetch(`search?${params.toString()}`, searchResponseSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoSearch(q, specialty, difficulty);
    }
    throw error;
  }
}

/** Autocompletado por prefijo/substring (search-svc). */
export async function suggestItems(q: string): Promise<SuggestResponse> {
  const params = new URLSearchParams({ q });
  try {
    return await apiFetch(`search/suggest?${params.toString()}`, suggestResponseSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoSuggestions(q);
    }
    throw error;
  }
}

/** Especialidades disponibles con conteo de items (browse por especialidad). */
export async function browseSpecialties(): Promise<SpecialtyCount[]> {
  try {
    return await apiFetch('browse/specialties', z.array(specialtyCountSchema));
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoSpecialties();
    }
    throw error;
  }
}

/** "Continúa donde lo dejaste": últimos items con los que interactuó el usuario. */
export async function getContinueItems(userId: string): Promise<ContinueItem[]> {
  const params = new URLSearchParams({ user_id: userId });
  try {
    return await apiFetch(`me/continue?${params.toString()}`, z.array(continueItemSchema));
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoContinue();
    }
    throw error;
  }
}
