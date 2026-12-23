'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClipboardList } from 'lucide-react';
import { useSimulacroStore } from '@/stores/simulacroStore';
import { SpecialtyQuotaPicker } from '@/components/simulacro/SpecialtyQuotaPicker';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';

/** Configuración del simulacro CAT: cuota de contenido opcional por especialidad. */
export default function SimulacroStartPage() {
  const router = useRouter();
  const [specialties, setSpecialties] = useState<string[]>([]);
  const startSession = useSimulacroStore((state) => state.startSession);
  const loading = useSimulacroStore((state) => state.loading);
  const error = useSimulacroStore((state) => state.error);

  async function handleStart() {
    const quota =
      specialties.length > 0
        ? Object.fromEntries(specialties.map((s) => [s, 1 / specialties.length]))
        : undefined;
    const simulacroId = await startSession(quota);
    if (simulacroId) {
      router.push(`/simulacro/${simulacroId}`);
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold text-text">Configurar simulacro</h1>
        <p className="text-text-muted">
          Test adaptativo (CAT/IRT). Cada pregunta se selecciona según tu nivel estimado.
        </p>
      </div>

      <Alert variant="info">
        Sin feedback inmediato — condiciones de examen real. El test termina cuando la
        estimación de tu habilidad (θ) alcanza suficiente precisión o tras 40 preguntas.
      </Alert>

      <Card className="flex flex-col gap-4">
        <div>
          <CardTitle>Especialidades a priorizar</CardTitle>
          <CardDescription>Opcional. Sin selección, se aplica una cuota balanceada.</CardDescription>
        </div>
        <SpecialtyQuotaPicker selected={specialties} onChange={setSpecialties} />
      </Card>

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      <Button size="lg" onClick={handleStart} disabled={loading}>
        <ClipboardList className="size-5" aria-hidden />
        {loading ? 'Preparando simulacro…' : 'Iniciar simulacro'}
      </Button>
    </div>
  );
}
