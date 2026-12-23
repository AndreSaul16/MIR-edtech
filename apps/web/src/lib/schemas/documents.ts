import { z } from 'zod';

/** Tipo de documento generado (ai-gen-svc). */
export const documentTypeSchema = z.enum([
  'specialty_summary',
  'study_sheet',
  'concept_map',
  'progress_report',
]);
export type DocumentType = z.infer<typeof documentTypeSchema>;

/** Cita trazable a una fuente oficial (mismo principio que el tutor RAG). */
export const documentCitationSchema = z.object({
  source: z.string().optional(),
  section: z.string().optional(),
  url: z.string().optional(),
});
export type DocumentCitation = z.infer<typeof documentCitationSchema>;

/** Documento generado y persistido (generated_documents). */
export const generatedDocumentSchema = z.object({
  id: z.string().min(1),
  user_id: z.string().min(1),
  type: documentTypeSchema,
  title: z.string().min(1),
  specialty_id: z.string().nullable().optional(),
  concept_tags: z.array(z.string()).default([]),
  content_markdown: z.string(),
  content_pdf_url: z.string().nullable().optional(),
  citations: z.array(documentCitationSchema).default([]),
  nli_verified: z.boolean().default(false),
  version: z.number().int().positive().default(1),
  previous_version_id: z.string().nullable().optional(),
  is_shared: z.boolean().default(false),
  created_at: z.iso.datetime({ local: true }),
});
export type GeneratedDocument = z.infer<typeof generatedDocumentSchema>;

/** GET /documents?type=&cursor=&limit= */
export const documentListResponseSchema = z.object({
  data: z.array(generatedDocumentSchema),
  next_cursor: z.string().nullable(),
});
export type DocumentListResponse = z.infer<typeof documentListResponseSchema>;

/** GET /documents/{id} */
export const documentDetailResponseSchema = z.object({
  document: generatedDocumentSchema,
});

/** POST /documents/generate (request). */
export const generateDocumentRequestSchema = z.object({
  type: documentTypeSchema,
  specialty_id: z.string().optional(),
  concept_tags: z.array(z.string()).optional(),
});
export type GenerateDocumentRequest = z.infer<typeof generateDocumentRequestSchema>;

/** POST /documents/generate (response, 202). */
export const generateDocumentResponseSchema = z.object({
  job_id: z.string().min(1),
});
export type GenerateDocumentResponse = z.infer<typeof generateDocumentResponseSchema>;

/** POST /documents/{id}/export-pdf */
export const exportPdfResponseSchema = z.object({
  pdf_url: z.string().min(1),
  expires_in: z.number().int().positive(),
});
export type ExportPdfResponse = z.infer<typeof exportPdfResponseSchema>;

/** POST /documents/{id}/share */
export const shareTargetSchema = z.enum(['group', 'forum']);
export type ShareTarget = z.infer<typeof shareTargetSchema>;

export const shareDocumentRequestSchema = z.object({
  target: shareTargetSchema,
  group_id: z.string().optional(),
});
export type ShareDocumentRequest = z.infer<typeof shareDocumentRequestSchema>;

export const shareDocumentResponseSchema = z.object({
  shared: z.literal(true),
  share_url: z.string().min(1),
});
export type ShareDocumentResponse = z.infer<typeof shareDocumentResponseSchema>;
