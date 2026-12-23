'use client';

import { useState } from 'react';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { onboardingGoalStepSchema } from '@/lib/schemas/onboarding';
import { updateProfile } from '@/lib/api/account';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';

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

/** Paso 2: especialidad y año objetivo del MIR (RF-63). */
export function GoalStep() {
  const goalStep = useOnboardingStore((s) => s.goalStep);
  const setGoalStep = useOnboardingStore((s) => s.setGoalStep);
  const nextStep = useOnboardingStore((s) => s.nextStep);
  const prevStep = useOnboardingStore((s) => s.prevStep);

  const [targetSpecialty, setTargetSpecialty] = useState(goalStep?.target_specialty ?? '');
  const [examYear, setExamYear] = useState(String(goalStep?.exam_year ?? CURRENT_YEAR + 1));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleContinue() {
    const parsed = onboardingGoalStepSchema.safeParse({
      target_specialty: targetSpecialty,
      exam_year: Number(examYear),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos introducidos');
      return;
    }
    setError(null);
    setGoalStep(parsed.data);
    setSaving(true);
    try {
      await updateProfile({
        target_specialty: parsed.data.target_specialty,
        exam_year: parsed.data.exam_year,
      });
    } catch {
      // No bloqueamos el wizard si el guardado del perfil falla; se puede reintentar luego
      // desde /profile. El objetivo ya queda en el estado local del onboarding.
    } finally {
      setSaving(false);
    }
    nextStep();
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-xl font-semibold text-text">Tu objetivo MIR</h2>
        <p className="text-sm text-text-muted">
          Usaremos esto para priorizar tu plan y tus recomendaciones.
        </p>
      </div>

      <Select
        label="Especialidad objetivo"
        placeholder="Elige una especialidad"
        options={SPECIALTY_OPTIONS}
        value={targetSpecialty}
        onChange={(event) => setTargetSpecialty(event.target.value)}
      />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="exam-year">Año en el que presentas el examen</Label>
        <Input
          id="exam-year"
          type="number"
          inputMode="numeric"
          min={CURRENT_YEAR}
          max={CURRENT_YEAR + 10}
          value={examYear}
          onChange={(event) => setExamYear(event.target.value)}
        />
      </div>

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      <div className="flex gap-3">
        <Button type="button" variant="secondary" onClick={prevStep} className="flex-1">
          Atrás
        </Button>
        <Button type="button" onClick={handleContinue} disabled={saving} className="flex-1">
          {saving ? 'Guardando…' : 'Continuar'}
        </Button>
      </div>
    </div>
  );
}
