'use client';

import { useState } from 'react';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { onboardingProfileStepSchema } from '@/lib/schemas/onboarding';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { Input } from '@/components/ui/Input';
import { Switch } from '@/components/ui/Switch';
import { Label } from '@/components/ui/Label';

/** Paso 1: perfil y experiencia previa de estudio (RF-63, RF-65). */
export function ProfileStep() {
  const profileStep = useOnboardingStore((s) => s.profileStep);
  const setProfileStep = useOnboardingStore((s) => s.setProfileStep);
  const nextStep = useOnboardingStore((s) => s.nextStep);

  const [bio, setBio] = useState(profileStep.bio ?? '');
  const [usedSpacedRepetition, setUsedSpacedRepetition] = useState(profileStep.used_spaced_repetition);
  const [cardsPerDay, setCardsPerDay] = useState(String(profileStep.cards_per_day));
  const [error, setError] = useState<string | null>(null);

  function handleContinue() {
    const parsed = onboardingProfileStepSchema.safeParse({
      bio: bio || undefined,
      used_spaced_repetition: usedSpacedRepetition,
      cards_per_day: Number(cardsPerDay),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos introducidos');
      return;
    }
    setError(null);
    setProfileStep(parsed.data);
    nextStep();
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-xl font-semibold text-text">Cuéntanos sobre ti</h2>
        <p className="text-sm text-text-muted">
          Nos ayuda a calibrar tu plan de estudio desde el primer día.
        </p>
      </div>

      <Textarea
        label="Bio (opcional)"
        placeholder="Ej: Opositor MIR, graduado en 2025, estudio por las tardes…"
        value={bio}
        onChange={(event) => setBio(event.target.value)}
        maxLength={500}
      />

      <Switch
        checked={usedSpacedRepetition}
        onCheckedChange={setUsedSpacedRepetition}
        label="¿Has usado repetición espaciada antes (Anki u otra app)?"
      />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cards-per-day">¿Cuántas tarjetas sueles repasar al día?</Label>
        <Input
          id="cards-per-day"
          type="number"
          inputMode="numeric"
          min={0}
          max={500}
          value={cardsPerDay}
          onChange={(event) => setCardsPerDay(event.target.value)}
        />
      </div>

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      <Button type="button" onClick={handleContinue} className="w-full">
        Continuar
      </Button>
    </div>
  );
}
