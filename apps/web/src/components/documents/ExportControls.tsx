'use client';

import { useState } from 'react';
import { Download, Loader2, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/useToast';
import { ApiError } from '@/lib/api/client';
import { exportDocumentPdf, shareDocument } from '@/lib/api/documents';

export interface ExportControlsProps {
  documentId: string;
  isShared: boolean;
}

/**
 * Acciones de exportación y compartir. Son mutaciones con efecto real (generan un PDF /
 * publican en el foro), así que no tienen fallback demo: si el backend no responde se
 * informa con un toast en vez de simular éxito.
 */
export function ExportControls({ documentId, isShared }: ExportControlsProps) {
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);
  const [sharing, setSharing] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      const { pdf_url: pdfUrl } = await exportDocumentPdf(documentId);
      window.open(pdfUrl, '_blank', 'noopener,noreferrer');
      toast({ title: 'PDF listo', description: 'Se abrió en una pestaña nueva.', variant: 'success' });
    } catch (error) {
      const offline = error instanceof ApiError && error.offline;
      toast({
        title: 'No se pudo exportar',
        description: offline
          ? 'La exportación a PDF requiere conexión con el servidor.'
          : 'Inténtalo de nuevo en unos minutos.',
        variant: 'danger',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleShare = async () => {
    setSharing(true);
    try {
      await shareDocument(documentId, { target: 'forum' });
      toast({ title: 'Documento compartido', description: 'Ya es visible en el foro.', variant: 'success' });
    } catch (error) {
      const offline = error instanceof ApiError && error.offline;
      toast({
        title: 'No se pudo compartir',
        description: offline
          ? 'Compartir requiere conexión con el servidor.'
          : 'Inténtalo de nuevo en unos minutos.',
        variant: 'danger',
      });
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-3">
      <Button type="button" variant="secondary" onClick={() => void handleExport()} disabled={exporting}>
        {exporting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
        Exportar PDF
      </Button>
      <Button type="button" variant="ghost" onClick={() => void handleShare()} disabled={sharing || isShared}>
        {sharing ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Share2 className="size-4" aria-hidden />}
        {isShared ? 'Ya compartido en el foro' : 'Compartir en el foro'}
      </Button>
    </div>
  );
}
