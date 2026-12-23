'use client';

import { useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/useToast';
import { createGroup, type CreateGroupInput } from '@/lib/api/social';
import type { GroupVisibility } from '@/lib/schemas/social';

export interface CreateGroupModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (result: { group_id: string; invite_code: string | null }, input: CreateGroupInput) => void;
}

const VISIBILITY_OPTIONS: { value: GroupVisibility; label: string }[] = [
  { value: 'public', label: 'Público — cualquiera puede unirse' },
  { value: 'private', label: 'Privado — requiere aprobación' },
  { value: 'code', label: 'Por código de invitación' },
];

export function CreateGroupModal({ open, onClose, onCreated }: CreateGroupModalProps) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<GroupVisibility>('public');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setName('');
    setDescription('');
    setVisibility('public');
    setError(null);
  };

  const handleClose = () => {
    if (submitting) return;
    reset();
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (name.trim().length < 3) {
      setError('El nombre debe tener al menos 3 caracteres.');
      return;
    }
    setSubmitting(true);
    setError(null);
    const input: CreateGroupInput = {
      name: name.trim(),
      description: description.trim() || undefined,
      visibility,
    };
    try {
      const result = await createGroup(input);
      toast({
        title: 'Grupo creado',
        description: result.invite_code ? `Código de invitación: ${result.invite_code}` : undefined,
        variant: 'success',
      });
      onCreated(result, input);
      reset();
    } catch {
      setError('No se pudo crear el grupo. Inténtalo de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Crear grupo de estudio"
      description="Define nombre, visibilidad y una breve descripción."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label="Nombre"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ej. Cardio a tope"
          maxLength={100}
          required
        />
        <Textarea
          label="Descripción (opcional)"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="¿Qué objetivo tiene el grupo?"
          rows={3}
        />
        <Select
          label="Visibilidad"
          value={visibility}
          onChange={(event) => setVisibility(event.target.value as GroupVisibility)}
          options={VISIBILITY_OPTIONS}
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
            {submitting ? 'Creando…' : 'Crear grupo'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
