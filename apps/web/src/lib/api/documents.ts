import { apiFetch, ApiError } from '@/lib/api/client';
import {
  documentDetailResponseSchema,
  documentListResponseSchema,
  exportPdfResponseSchema,
  generateDocumentResponseSchema,
  shareDocumentResponseSchema,
  type DocumentListResponse,
  type ExportPdfResponse,
  type GenerateDocumentRequest,
  type GeneratedDocument,
  type ShareDocumentRequest,
  type ShareDocumentResponse,
} from '@/lib/schemas/documents';

export interface ListDocumentsParams {
  type?: string;
  cursor?: string;
  limit?: number;
}

const DEMO_SPECIALTY_SUMMARY: GeneratedDocument = {
  id: 'demo-specialty-summary',
  user_id: 'demo-user',
  type: 'specialty_summary',
  title: 'Resumen de Cardiología — gaps prioritarios',
  specialty_id: null,
  concept_tags: ['farmacologia_cardio', 'valvulopatias'],
  content_markdown:
    '# Cardiología — resumen personalizado\n\n' +
    'Enfocado en los conceptos donde tu dominio (p_mastery) es más bajo.\n\n' +
    '## Farmacología cardiovascular\n\n' +
    'Los IECA/ARA-II son primera línea en insuficiencia cardíaca con FEVI reducida. ' +
    'Los betabloqueantes reducen mortalidad tras titulación progresiva. Evita AINEs en ' +
    'pacientes con IC descompensada.\n\n' +
    '- Antagonistas de la aldosterona: espironolactona, eplerenona\n' +
    '- ARNI (sacubitrilo/valsartán) en IC-FEr sintomática\n\n' +
    '## Valvulopatías\n\n' +
    'La estenosis aórtica sintomática grave tiene indicación de reemplazo valvular ' +
    '(quirúrgico o TAVI según riesgo). El soplo mesosistólico irradiado a carótidas es su hallazgo clásico.',
  content_pdf_url: null,
  citations: [
    { source: 'Guía ESC Insuficiencia Cardíaca 2021', section: '§4.2', url: undefined },
    { source: 'Guía ESC Valvulopatías 2021', section: '§6.1', url: undefined },
  ],
  nli_verified: true,
  version: 1,
  previous_version_id: null,
  is_shared: false,
  created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
};

const DEMO_STUDY_SHEET: GeneratedDocument = {
  id: 'demo-study-sheet',
  user_id: 'demo-user',
  type: 'study_sheet',
  title: 'Study sheet — Síndrome nefrótico',
  specialty_id: null,
  concept_tags: ['glomerulopatias'],
  content_markdown:
    '# Síndrome nefrótico — una página\n\n' +
    '**Concepto clave:** proteinuria > 3.5 g/24h + hipoalbuminemia + edema + hiperlipidemia.\n\n' +
    '## Causa más frecuente en adultos\n\nNefropatía membranosa.\n\n' +
    '## Errores comunes\n\n' +
    '- Confundir síndrome nefrótico con nefrítico (este último cursa con hematuria e HTA).\n' +
    '- Olvidar el riesgo trombótico (pérdida urinaria de antitrombina III).\n',
  content_pdf_url: null,
  citations: [{ source: 'KDIGO Glomerulonephritis 2021', section: '§2', url: undefined }],
  nli_verified: true,
  version: 1,
  previous_version_id: null,
  is_shared: false,
  created_at: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
};

/** Documento generado sintéticamente para demostrar la UI sin backend (determinista, id estable). */
export function demoDocument(id: string): GeneratedDocument {
  const catalog: Record<string, GeneratedDocument> = {
    'demo-specialty-summary': DEMO_SPECIALTY_SUMMARY,
    'demo-study-sheet': DEMO_STUDY_SHEET,
  };
  return catalog[id] ?? DEMO_SPECIALTY_SUMMARY;
}

export const DEMO_DOCUMENT_IDS = ['demo-specialty-summary', 'demo-study-sheet'];
const DEMO_IDS = DEMO_DOCUMENT_IDS;

export function demoDocumentList(): DocumentListResponse {
  return { data: DEMO_IDS.map(demoDocument), next_cursor: null };
}

/** Lista documentos generados del usuario. Cae a un banco demo si el gateway no responde. */
export async function listDocuments(params: ListDocumentsParams = {}): Promise<DocumentListResponse> {
  const search = new URLSearchParams();
  if (params.type) search.set('type', params.type);
  if (params.cursor) search.set('cursor', params.cursor);
  if (params.limit) search.set('limit', String(params.limit));
  const qs = search.toString();

  try {
    return await apiFetch(`documents${qs ? `?${qs}` : ''}`, documentListResponseSchema);
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoDocumentList();
    }
    throw error;
  }
}

/** Obtiene un documento por id. Cae a demo si el id es de demostración o el gateway no responde. */
export async function getDocument(id: string): Promise<GeneratedDocument> {
  try {
    const res = await apiFetch(`documents/${id}`, documentDetailResponseSchema);
    return res.document;
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      return demoDocument(id);
    }
    if (DEMO_IDS.includes(id)) {
      return demoDocument(id);
    }
    throw error;
  }
}

/**
 * Genera un documento personalizado. El endpoint real es asíncrono (202 + job_id sin
 * relación directa con el id final del documento, todavía sin endpoint de polling en
 * ai-gen-svc). En modo demo devolvemos un documento ya completo y determinista para que
 * el flujo generar → ver sea demostrable sin backend; `demo: true` señala a la UI que
 * puede navegar directo al detalle con ese id.
 */
export async function generateDocument(
  input: GenerateDocumentRequest,
): Promise<{ job_id: string; demo: boolean }> {
  try {
    const res = await apiFetch('documents/generate', generateDocumentResponseSchema, {
      method: 'POST',
      body: input,
    });
    return { job_id: res.job_id, demo: false };
  } catch (error) {
    if (error instanceof ApiError && error.offline) {
      const demoId = input.type === 'study_sheet' ? 'demo-study-sheet' : 'demo-specialty-summary';
      return { job_id: demoId, demo: true };
    }
    throw error;
  }
}

/** Exporta un documento a PDF. Sin fallback demo: requiere backend real (genera un archivo). */
export async function exportDocumentPdf(id: string): Promise<ExportPdfResponse> {
  return apiFetch(`documents/${id}/export-pdf`, exportPdfResponseSchema, { method: 'POST' });
}

/** Comparte un documento (foro/grupo). Sin fallback demo: es una acción con efecto real. */
export async function shareDocument(
  id: string,
  input: ShareDocumentRequest,
): Promise<ShareDocumentResponse> {
  return apiFetch(`documents/${id}/share`, shareDocumentResponseSchema, {
    method: 'POST',
    body: input,
  });
}
