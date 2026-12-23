'use client';

import { useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/useToast';
import { createForumThread } from '@/lib/api/social';
import type { ForumThread } from '@/lib/schemas/social';

export interface NewThreadModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (thread: ForumThread) => void;
}

export function NewThreadModal({ open, onClose, onCreated }: NewThreadModalProps) {
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setTitle('');
    setBody('');
    setError(null);
  };

  const handleClose = () => {
    if (submitting) return;
    reset();
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (title.trim().length < 5) {
      setError('El título debe tener al menos 5 caracteres.');
      return;
    }
    if (body.trim().length === 0) {
      setError('Escribe el contenido de la duda.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await createForumThread({ title: title.trim(), body: body.trim() });
      onCreated({
        id: result.thread_id,
        title: title.trim(),
        body: body.trim(),
        author_id: 'me',
        author_display_name: 'Tú',
        tags: [],
        is_resolved: false,
        view_count: 0,
        reply_count: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      toast({ title: 'Hilo publicado', variant: 'success' });
      reset();
    } catch {
      setError('No se pudo publicar el hilo. Inténtalo de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title="Nueva pregunta" description="Comparte tu duda con la comunidad.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label="Título"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Ej. ¿Por qué IECA y no ARA-II en IC-FEr de novo?"
          maxLength={200}
          required
        />
        <Textarea
          label="Detalle"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Da contexto: ítem relacionado, qué has entendido, dónde te bloqueas…"
          rows={4}
          required
        />
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={handleClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Publicando…' : 'Publicar'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
