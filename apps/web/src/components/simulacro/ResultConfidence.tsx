import { BarChart3, Target } from 'lucide-react';
import type { SimulacroResult } from '@/lib/schemas/simulacro';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { StatCard } from '@/components/ui/StatCard';

export interface ResultConfidenceProps {
  result: SimulacroResult;
}

/**
 * Resultado del simulacro CAT: muestra θ con su intervalo de confianza al 95%,
 * nunca una "nota cruda" (RF cat-svc). Incluye desglose por especialidad.
 */
export function ResultConfidence({ result }: ResultConfidenceProps) {
  const { theta, ci95, confidence_band, item_count, per_specialty } = result;

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col items-center gap-3 py-8 text-center">
        <Target className="size-10 text-accent" aria-hidden />
        <span className="font-display text-4xl font-bold text-text">θ = {theta.toFixed(2)}</span>
        <span className="text-sm text-text-muted">
          IC 95%: [{ci95.lower.toFixed(2)}, {ci95.upper.toFixed(2)}]
        </span>
        <Badge variant="primary" className="mt-1">
          {confidence_band}
        </Badge>
      </Card>

      <div className="grid grid-cols-2 gap-4">
        <StatCard label="Ítems administrados" value={item_count} icon={BarChart3} />
        <StatCard
          label="Margen de error (SE)"
          value={result.se.toFixed(2)}
          icon={Target}
        />
      </div>

      {per_specialty.length > 0 ? (
        <Card>
          <CardTitle>Desglose por especialidad</CardTitle>
          <CardDescription>θ estimado y nº de ítems administrados por área</CardDescription>
          <CardContent className="mt-4 flex flex-col gap-3">
            {per_specialty.map((spec) => (
              <div
                key={spec.specialty}
                className="flex items-center justify-between border-b border-border pb-2 last:border-0 last:pb-0"
              >
                <span className="text-sm font-medium text-text">{spec.specialty}</span>
                <span className="text-sm text-text-muted">
                  {spec.item_count} ítem{spec.item_count === 1 ? '' : 's'}
                  {spec.theta !== undefined ? ` · θ ${spec.theta.toFixed(2)}` : ''}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
