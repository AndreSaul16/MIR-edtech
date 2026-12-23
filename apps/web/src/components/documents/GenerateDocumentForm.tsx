'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/useToast';
import { generateDocument } from '@/lib/api/documents';
import type { DocumentType } from '@/lib/schemas/documents';

const TYPE_OPTIONS: { value: DocumentType; label: string }[] = [
  { value: 'specialty_summary', label: 'Resumen de especialidad' },
  { value: 'study_sheet', label: 'Study sheet (una página)' },
  { value: 'concept_map', label: 'Mapa conceptual' },
  { value: 'progress_report', label: 'Reporte de progreso' },
];

/** Botón + modal para lanzar la generación de un documento personalizado (ai-gen-svc). */
export function GenerateDocumentForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<DocumentType>('specialty_summary');
  const [specialtyId, setSpecialtyId] = useState('');
  const [conceptTags, setConceptTags] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const tags = conceptTags
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t.length > 0);

      const result = await generateDocument({
        type,
        specialty_id: specialtyId.trim() || undefined,
        concept_tags: tags.length > 0 ? tags : undefined,
      });

      setOpen(false);
      if (result.demo) {
        toast({ title: 'Documento generado', description: 'Ya puedes revisarlo.', variant: 'success' });
        router.push(`/documents/${result.job_id}`);
      } else {
        toast({
          title: 'Generación iniciada',
          description: 'Tu documento aparecerá en la lista en cuanto esté listo.',
          variant: 'default',
        });
        router.refresh();
      }
    } catch {
      toast({
        title: 'No se pudo generar el documento',
        description: 'Inténtalo de nuevo en unos minutos.',
        variant: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <Sparkles className="size-4" aria-hidden />
        Generar documento
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Generar documento personalizado"
        description="Se enfoca en los conceptos donde tu dominio es más bajo, con citas trazables."
      >
        <form className="flex flex-col gap-4" onSubmit={(e) => void handleSubmit(e)}>
          <Select
            label="Tipo de documento"
            options={TYPE_OPTIONS}
            value={type}
            onChange={(e) => setType(e.target.value as DocumentType)}
          />
          <Input
            label="Especialidad (opcional)"
            placeholder="p. ej. Cardiología"
            value={specialtyId}
            onChange={(e) => setSpecialtyId(e.target.value)}
          />
          <Textarea
            label="Conceptos a incluir (opcional, separados por comas)"
            placeholder="farmacologia_cardio, valvulopatias"
            value={conceptTags}
            onChange={(e) => setConceptTags(e.target.value)}
            rows={2}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Generando…' : 'Generar'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
