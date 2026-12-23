import { apiFetch, ApiError } from '@/lib/api/client';
import {
  recommendationsResponseSchema,
  relatedItemsResponseSchema,
  itemDetailSchema,
  type RecommendationsResponse,
  type RelatedItemsResponse,
  type ItemDetail,
} from '@/lib/schemas/recommendation';

/** Recomendación híbrida de demostración (content-based + collaborative + gaps DKT). */
function demoRecommendations(): RecommendationsResponse {
  return {
    items: [
      {
        item_id: '66666666-6666-4666-8666-666666666661',
        reason: 'Gap DKT detectado en Nefrología',
        score: 0.92,
      },
      {
        item_id: '66666666-6666-4666-8666-666666666662',
        reason: 'Relacionado con lo que estudiaste',
        score: 0.81,
      },
    ],
    paths: [
      {
        path_id: '44444444-4444-4444-8444-444444444442',
        reason: 'Recomendado tras tu último simulacro',
      },
    ],
  };
}

function demoRelatedItems(): RelatedItemsResponse {
  return {
    data: [
      {
        id: '66666666-6666-4666-8666-666666666663',
        stem: 'Manejo inicial de la crisis hipertensiva',
        specialty: 'Cardiología',
      },
      {
        id: '66666666-6666-4666-8666-666666666664',
        stem: 'Diagnóstico diferencial de la hiponatremia',
        specialty: 'Nefrología',
      },
    ],
    reasons: ['Otros usuarios que estudiaron este ítem también estudiaron estos'],
  };
}

function demoItemDetail(id: string): ItemDetail {
  return {
    id,
    stem: 'Mujer de 45 años con poliuria, polidipsia y glucemia basal de 180 mg/dL en dos determinaciones. ¿Diagnóstico?',
    options: [
      { id: 'a', text: 'Diabetes mellitus tipo 2' },
      { id: 'b', text: 'Diabetes insípida' },
      { id: 'c', text: 'Síndrome de Cushing' },
      { id: 'd', text: 'Intolerancia a la glucosa' },
    ],
    specialty: 'Endocrinología',
    correct_option_id: 'a',
    explanation:
      'Dos glucemias basales ≥126 mg/dL confirman diabetes mellitus según los criterios diagnósticos vigentes.',
  };
}

/** "Qué estudiar después": híbrido content-based + collaborative + gaps DKT. */
export async function getNextRecommendations(): Promise<RecommendationsResponse> {
  try {
    return await apiFetch('recommendations/next', recommendationsResponseSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoRecommendations();
    }
    throw error;
  }
}

/** Ítems relacionados por concept_tags/especialidad y collaborative filtering. */
export async function getRelatedItems(itemId: string): Promise<RelatedItemsResponse> {
  try {
    return await apiFetch(`items/${itemId}/related`, relatedItemsResponseSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoRelatedItems();
    }
    throw error;
  }
}

/** Detalle completo de un ítem: enunciado, opciones y explicación. */
export async function getItemDetail(itemId: string): Promise<ItemDetail> {
  try {
    return await apiFetch(`items/${itemId}`, itemDetailSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoItemDetail(itemId);
    }
    throw error;
  }
}
