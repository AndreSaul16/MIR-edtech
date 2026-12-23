import type { Metadata } from 'next';
import { FileStack } from 'lucide-react';
import { serverFetch } from '@/lib/api/server';
import { documentListResponseSchema, type DocumentListResponse } from '@/lib/schemas/documents';
import { demoDocumentList } from '@/lib/api/documents';
import { DocumentCard } from '@/components/documents/DocumentCard';
import { GenerateDocumentForm } from '@/components/documents/GenerateDocumentForm';
import { EmptyState } from '@/components/ui/EmptyState';

export const metadata: Metadata = { title: 'Documentos' };

// Server Component: lista los documentos generados del usuario (ai-gen-svc).
// Si el gateway no responde, se degrada a un banco demo determinista (mismo id que
// usa la generación demo) para que la pantalla siga siendo demostrable sin backend.
export default async function DocumentsPage() {
  const response: DocumentListResponse | null = await serverFetch(
    'documents',
    documentListResponseSchema,
  );
  const documents = response ? response.data : demoDocumentList().data;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-text">
            <FileStack className="size-6 text-primary" aria-hidden />
            Documentos
          </h1>
          <p className="text-text-muted">
            Resúmenes, study sheets y mapas conceptuales generados a partir de tus gaps.
          </p>
        </div>
        <GenerateDocumentForm />
      </div>

      {documents.length === 0 ? (
        <EmptyState
          icon={FileStack}
          title="Aún no tienes documentos"
          description="Genera tu primer resumen personalizado enfocado en lo que necesitas repasar."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {documents.map((doc) => (
            <DocumentCard key={doc.id} document={doc} />
          ))}
        </ul>
      )}

      {response === null ? (
        <p className="text-sm text-text-muted">
          No se pudo cargar el listado desde el servidor. Mostrando estado sin conexión.
        </p>
      ) : null}
    </div>
  );
}
