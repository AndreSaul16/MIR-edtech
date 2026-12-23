import Link from 'next/link';
import { FileText, ShieldCheck, Share2 } from 'lucide-react';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import type { GeneratedDocument } from '@/lib/schemas/documents';

const TYPE_LABEL: Record<GeneratedDocument['type'], string> = {
  specialty_summary: 'Resumen de especialidad',
  study_sheet: 'Study sheet',
  concept_map: 'Mapa conceptual',
  progress_report: 'Reporte de progreso',
};

export interface DocumentCardProps {
  document: GeneratedDocument;
}

/** Tarjeta de un documento generado en el listado. */
export function DocumentCard({ document }: DocumentCardProps) {
  const createdAt = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' }).format(
    new Date(document.created_at),
  );

  return (
    <li>
      <Link
        href={`/documents/${document.id}`}
        className="block rounded-card focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Card className="transition-colors hover:bg-surface-elevated">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileText className="size-5 text-primary" aria-hidden />
              <CardTitle className="text-base">{document.title}</CardTitle>
            </div>
            {document.is_shared ? (
              <Badge variant="outline" className="shrink-0">
                <Share2 className="size-3" aria-hidden />
                Compartido
              </Badge>
            ) : null}
          </div>
          <CardDescription className="mt-2 flex flex-wrap items-center gap-2">
            <Badge variant="primary">{TYPE_LABEL[document.type]}</Badge>
            <span className="text-xs text-text-muted">v{document.version}</span>
            <span className="text-xs text-text-muted">{createdAt}</span>
            {document.nli_verified ? (
              <span className="inline-flex items-center gap-1 text-xs text-accent">
                <ShieldCheck className="size-3.5" aria-hidden />
                Verificado
              </span>
            ) : null}
          </CardDescription>
        </Card>
      </Link>
    </li>
  );
}
