import { Sparkles } from 'lucide-react';
import type { MirPrediction } from '@/lib/schemas/analytics';

const CHART_WIDTH = 300;
const CHART_HEIGHT = 56;
const TRACK_Y = 30;
const TRACK_HEIGHT = 10;

/** Predicción de nota MIR con intervalo de confianza (RF-80). Gauge SVG inline. */
export function MIRPrediction({ prediction }: { prediction: MirPrediction }) {
  const { estimated_score, lower_bound, upper_bound, max_score, message } = prediction;
  const clamp = (value: number) => Math.min(max_score, Math.max(0, value));
  const xFor = (value: number) => (clamp(value) / max_score) * CHART_WIDTH;

  const bandX = xFor(lower_bound);
  const bandWidth = xFor(upper_bound) - bandX;
  const markerX = xFor(estimated_score);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline gap-2">
        <span className="font-display text-3xl font-bold text-text">
          {Math.round(estimated_score)}
        </span>
        <span className="text-sm text-text-muted">
          / {max_score} netas estimadas (IC {Math.round(lower_bound)}–{Math.round(upper_bound)})
        </span>
      </div>

      <svg
        role="img"
        aria-label={`Predicción de nota MIR: ${Math.round(estimated_score)} netas, intervalo de confianza entre ${Math.round(lower_bound)} y ${Math.round(upper_bound)}`}
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        className="w-full"
      >
        <rect
          x={0}
          y={TRACK_Y}
          width={CHART_WIDTH}
          height={TRACK_HEIGHT}
          rx={5}
          className="fill-surface-elevated"
        />
        <rect
          x={bandX}
          y={TRACK_Y}
          width={Math.max(2, bandWidth)}
          height={TRACK_HEIGHT}
          rx={5}
          className="fill-primary/35"
        />
        <line
          x1={markerX}
          x2={markerX}
          y1={TRACK_Y - 6}
          y2={TRACK_Y + TRACK_HEIGHT + 6}
          strokeWidth={3}
          strokeLinecap="round"
          className="stroke-primary"
        />
        <text x={0} y={CHART_HEIGHT - 2} className="fill-text-muted text-[9px]">
          0
        </text>
        <text x={CHART_WIDTH - 14} y={CHART_HEIGHT - 2} className="fill-text-muted text-[9px]">
          {max_score}
        </text>
      </svg>

      <p className="flex items-start gap-2 text-sm text-text-muted">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
        {message}
      </p>
    </div>
  );
}
