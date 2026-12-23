'use client';

import { useState } from 'react';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { Textarea } from '@/components/ui/Textarea';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Switch } from '@/components/ui/Switch';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/useToast';
import { updateProfile } from '@/lib/api/account';
import { profilePatchSchema, type Profile } from '@/lib/schemas/account';

const SPECIALTY_OPTIONS = [
  { value: 'CARD', label: 'Cardiología' },
  { value: 'NEFRO', label: 'Nefrología' },
  { value: 'DIGESTIVO', label: 'Digestivo' },
  { value: 'ENDO', label: 'Endocrinología' },
  { value: 'INF', label: 'Infecciosas' },
  { value: 'NEURO', label: 'Neurología' },
  { value: 'PEDIATRIA', label: 'Pediatría' },
  { value: 'PSIQUIATRIA', label: 'Psiquiatría' },
];

const CURRENT_YEAR = new Date().getFullYear();

export interface ProfileFormProps {
  initialProfile: Profile | null;
}

/** Formulario de perfil y visibilidad social opt-in (RF-44). */
export function ProfileForm({ initialProfile }: ProfileFormProps) {
  const { toast } = useToast();
  const [bio, setBio] = useState(initialProfile?.bio ?? '');
  const [targetSpecialty, setTargetSpecialty] = useState(initialProfile?.target_specialty ?? '');
  const [examYear, setExamYear] = useState(String(initialProfile?.exam_year ?? CURRENT_YEAR + 1));
  const [isPublic, setIsPublic] = useState(initialProfile?.is_public ?? false);
  const [showBadges, setShowBadges] = useState(initialProfile?.show_badges ?? true);
  const [showStreak, setShowStreak] = useState(initialProfile?.show_streak ?? true);
  const [showSpecialties, setShowSpecialties] = useState(initialProfile?.show_specialties ?? true);
  const [showBio, setShowBio] = useState(initialProfile?.show_bio ?? true);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = profilePatchSchema.safeParse({
      bio: bio || null,
      target_specialty: targetSpecialty || null,
      exam_year: examYear ? Number(examYear) : null,
      is_public: isPublic,
      show_badges: showBadges,
      show_streak: showStreak,
      show_specialties: showSpecialties,
      show_bio: showBio,
    });
    if (!parsed.success) {
      toast({ title: 'Revisa los datos del perfil', variant: 'danger' });
      return;
    }
    setSaving(true);
    try {
      await updateProfile(parsed.data);
      toast({ title: 'Perfil actualizado', variant: 'success' });
    } catch {
      toast({ title: 'No se pudo guardar el perfil', variant: 'danger' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardTitle>Tu perfil</CardTitle>
      <CardDescription className="mb-4">
        Decide qué comparte tu perfil público. Nunca se muestran notas de simulacros ni p_mastery.
      </CardDescription>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Textarea
          label="Bio"
          value={bio}
          onChange={(event) => setBio(event.target.value)}
          maxLength={500}
          placeholder="Cuéntale a la comunidad sobre ti"
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Especialidad objetivo"
            placeholder="Sin especificar"
            options={SPECIALTY_OPTIONS}
            value={targetSpecialty ?? ''}
            onChange={(event) => setTargetSpecialty(event.target.value)}
          />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-exam-year">Año MIR</Label>
            <Input
              id="profile-exam-year"
              type="number"
              inputMode="numeric"
              value={examYear}
              onChange={(event) => setExamYear(event.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-border pt-4">
          <p className="text-sm font-medium text-text">Visibilidad del perfil</p>
          <Switch checked={isPublic} onCheckedChange={setIsPublic} label="Perfil público (visible a otros opositores)" />
          <Switch checked={showBio} onCheckedChange={setShowBio} label="Mostrar bio" disabled={!isPublic} />
          <Switch checked={showBadges} onCheckedChange={setShowBadges} label="Mostrar logros" disabled={!isPublic} />
          <Switch checked={showStreak} onCheckedChange={setShowStreak} label="Mostrar racha" disabled={!isPublic} />
          <Switch
            checked={showSpecialties}
            onCheckedChange={setShowSpecialties}
            label="Mostrar especialidades en progreso"
            disabled={!isPublic}
          />
        </div>

        <Button type="submit" disabled={saving} className="mt-2 self-start">
          {saving ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </form>
    </Card>
  );
}
