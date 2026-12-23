'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useShallow } from 'zustand/react/shallow';
import { Compass } from 'lucide-react';
import { useSimulacroStore } from '@/stores/simulacroStore';
import { getSimulacroResult } from '@/lib/api/simulacro';
import type { SimulacroResult } from '@/lib/schemas/simulacro';
import { CATSession } from '@/components/simulacro/CATSession';
import { ResultConfidence } from '@/components/simulacro/ResultConfidence';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Spinner } from '@/components/ui/Spinner';

/** Simulacro CAT en curso: una pregunta a la vez, hasta la señal de parada del cat-svc. */
export default function SimulacroSessionPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    simulacroId,
    currentItem,
    theta,
    se,
    itemCount,
    minItems,
    maxItems,
    seThreshold,
    stopped,
    loading,
    error,
    submitAnswer,
    reset,
  } = useSimulacroStore(
    useShallow((state) => ({
      simulacroId: state.simulacroId,
      currentItem: state.currentItem,
      theta: state.theta,
      se: state.se,
      itemCount: state.itemCount,
      minItems: state.minItems,
      maxItems: state.maxItems,
      seThreshold: state.seThreshold,
      stopped: state.stopped,
      loading: state.loading,
      error: state.error,
      submitAnswer: state.submitAnswer,
      reset: state.reset,
    })),
  );

  const [result, setResult] = useState<SimulacroResult | null>(null);
  const [resultError, setResultError] = useState<string | null>(null);
  const [loadingResult, setLoadingResult] = useState(false);

  const sessionMatches = simulacroId === params.id;

  useEffect(() => {
    if (!sessionMatches || !stopped || !simulacroId || result) return;
    setLoadingResult(true);
    setResultError(null);
    getSimulacroResult(simulacroId)
      .then(setResult)
      .catch(() => setResultError('No se pudo cargar el resultado del simulacro.'))
      .finally(() => setLoadingResult(false));
  }, [sessionMatches, stopped, simulacroId, result]);

  if (!sessionMatches) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <EmptyState
          icon={Compass}
          title="No hay una sesión de simulacro activa"
          description="Configura un nuevo simulacro para empezar."
          action={<Button onClick={() => router.push('/simulacro/start')}>Configurar simulacro</Button>}
        />
      </div>
    );
  }

  if (stopped) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <h1 className="font-display text-2xl font-bold text-text">Resultado del simulacro</h1>
        {loadingResult ? (
          <div className="flex justify-center py-12">
            <Spinner />
          </div>
        ) : resultError ? (
          <ErrorState
            description={resultError}
            onRetry={() => {
              setResult(null);
            }}
          />
        ) : result ? (
          <>
            <ResultConfidence result={result} />
            <div className="flex gap-3">
              <Button
                onClick={() => {
                  reset();
                  router.push('/simulacro/start');
                }}
              >
                Nuevo simulacro
              </Button>
            </div>
          </>
        ) : null}
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <ErrorState description={error} onRetry={() => router.refresh()} />
      </div>
    );
  }

  if (!currentItem) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <CATSession
        item={currentItem}
        theta={theta}
        se={se}
        itemCount={itemCount}
        minItems={minItems}
        maxItems={maxItems}
        seThreshold={seThreshold}
        loading={loading}
        onAnswer={submitAnswer}
      />
    </div>
  );
}
