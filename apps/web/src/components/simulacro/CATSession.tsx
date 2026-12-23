'use client';

import { useEffect, useState } from 'react';
import { Gauge, Target } from 'lucide-react';
import type { CatItem } from '@/lib/schemas/simulacro';
import { Button } from '@/components/ui/Button';
import { Progress } from '@/components/ui/Progress';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils/cn';

export interface CATSessionProps {
  item: CatItem;
  theta: number;
  se: number;
  itemCount: number;
  minItems: number;
  maxItems: number;
  seThreshold: number;
  loading: boolean;
  onAnswer: (selectedOptionId: string) => void;
}

/**
 * Sesión de simulacro CAT: una pregunta a la vez, sin feedback inmediato
 * (condiciones de examen adaptativo). Muestra progreso de precisión (1 - SE)
 * y θ actual como referencia visible del avance, no como nota.
 */
export function CATSession({
  item,
  theta,
  se,
  itemCount,
  minItems,
  maxItems,
  seThreshold,
  loading,
  onAnswer,
}: CATSessionProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Reinicia la selección al cambiar de ítem.
  useEffect(() => {
    setSelectedId(null);
  }, [item.item_id]);

  // Precisión de la estimación: SE arranca en 1 y converge al umbral de parada.
  const precisionPct = Math.round(
    Math.min(1, Math.max(0, (1 - se) / (1 - seThreshold))) * 100,
  );

  function handleConfirm() {
    if (!selectedId || loading) return;
    onAnswer(selectedId);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-sm text-text-muted">
          <span className="flex items-center gap-2">
            <Target className="size-4 text-primary" aria-hidden />
            Pregunta {itemCount + 1}
            <span className="text-text-muted/70">
              (mín. {minItems} · máx. {maxItems})
            </span>
          </span>
          <span className="flex items-center gap-2">
            <Gauge className="size-4 text-accent" aria-hidden />
            θ {theta.toFixed(2)}
          </span>
        </div>
        <Progress
          value={precisionPct}
          label="Precisión de la estimación de habilidad"
        />
      </div>

      <div className="rounded-card border border-border bg-surface p-6" aria-live="polite">
        {item.specialty ? (
          <Badge variant="outline" className="mb-3">
            {item.specialty}
          </Badge>
        ) : null}
        <p className="text-lg font-medium text-text">{item.stem}</p>
      </div>

      <div role="radiogroup" aria-label="Opciones de respuesta" className="flex flex-col gap-3">
        {item.options.map((option, i) => {
          const selected = option.id === selectedId;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={loading}
              onClick={() => setSelectedId(option.id)}
              className={cn(
                'flex items-start gap-3 rounded-button border p-4 text-left text-text transition-colors',
                'focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60',
                selected
                  ? 'border-primary bg-primary/10'
                  : 'border-border bg-surface hover:bg-surface-elevated',
              )}
            >
              <span
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                  selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-text-muted',
                )}
              >
                {String.fromCharCode(65 + i)}
              </span>
              <span>{option.text}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between">
        <p className="text-xs text-text-muted">
          Sin feedback inmediato — condiciones de simulacro real.
        </p>
        <Button onClick={handleConfirm} disabled={!selectedId || loading}>
          {loading ? 'Enviando…' : 'Confirmar respuesta'}
        </Button>
      </div>
    </div>
  );
}
