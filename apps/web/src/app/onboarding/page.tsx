'use client';

import { Wizard } from '@/components/onboarding/Wizard';

// Client Component: wizard multi-paso con estado local (Zustand) y llamadas a onboarding-svc.
export default function OnboardingPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-bg px-4 py-10">
      <div className="mb-8 text-center">
        <h1 className="font-display text-2xl font-bold text-text">Bienvenido a MIR EdTech</h1>
        <p className="mt-1 text-sm text-text-muted">
          3 pasos rápidos para personalizar tu plan de estudio.
        </p>
      </div>
      <Wizard />
    </main>
  );
}
