'use client';

import { useOnboardingStore } from '@/stores/onboardingStore';
import { StepIndicator } from './StepIndicator';
import { ProfileStep } from './ProfileStep';
import { GoalStep } from './GoalStep';
import { AssessmentStep } from './AssessmentStep';
import { Card } from '@/components/ui/Card';

const STEPS = [
  { id: 'profile', label: 'Perfil' },
  { id: 'goal', label: 'Objetivo MIR' },
  { id: 'assessment', label: 'Assessment' },
];

/** Wizard de onboarding multi-paso: perfil → objetivo MIR → assessment inicial (RF-63/64). */
export function Wizard() {
  const step = useOnboardingStore((s) => s.step);
  const activeIndex = Math.max(
    0,
    STEPS.findIndex((s) => s.id === step),
  );

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <StepIndicator steps={STEPS} activeIndex={step === 'done' ? STEPS.length : activeIndex} />
      <Card>
        {step === 'profile' ? <ProfileStep /> : null}
        {step === 'goal' ? <GoalStep /> : null}
        {(step === 'assessment' || step === 'done') ? <AssessmentStep /> : null}
      </Card>
    </div>
  );
}
