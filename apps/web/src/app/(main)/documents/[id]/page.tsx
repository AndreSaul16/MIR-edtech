import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { serverFetch } from '@/lib/api/server';
import { documentDetailResponseSchema } from '@/lib/schemas/documents';
import { demoDocument, DEMO_DOCUMENT_IDS } from '@/lib/api/documents';
import { DocumentViewer } from '@/components/documents/DocumentViewer';
import { ExportControls } from '@/components/documents/ExportControls';
import { ErrorState } from '@/components/ui/ErrorState';

interface DocumentPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: DocumentPageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Documento — ${id}` };
}

// Server Component: obtiene el documento por id. Si el gateway no responde y el id es de
// demostración, se sirve el contenido demo determinista; en cualquier otro caso se
// muestra un estado degradado.
export default async function DocumentDetailPage({ params }: DocumentPageProps) {
  const { id } = await params;
  const response = await serverFetch(`documents/${id}`, documentDetailResponseSchema);
  const document = response?.document ?? (DEMO_DOCUMENT_IDS.includes(id) ? demoDocument(id) : null);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <Link
        href="/documents"
        className="inline-flex w-fit items-center gap-2 text-sm text-text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Volver a documentos
      </Link>

      {document === null ? (
        <ErrorState
          title="Documento no disponible"
          description="No se pudo cargar este documento. Puede que no exista o que el servidor no responda."
        />
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-2xl font-bold text-text">{document.title}</h1>
          </div>
          <ExportControls documentId={document.id} isShared={document.is_shared} />
          <DocumentViewer document={document} />
        </>
      )}
    </div>
  );
}
