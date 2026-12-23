import type { ActivityDay, ActivityLevel } from '@/lib/schemas/analytics';
import { cn } from '@/lib/utils/cn';

const CELL = 12;
const GAP = 3;
const STEP = CELL + GAP;

const LEVEL_CLASSES: Record<ActivityLevel, string> = {
  0: 'fill-surface-elevated',
  1: 'fill-primary/30',
  2: 'fill-primary/55',
  3: 'fill-primary/80',
  4: 'fill-primary',
};

function formatLabel(day: ActivityDay): string {
  const date = new Date(`${day.date}T00:00:00`);
  const label = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(date);
  return day.minutes > 0 ? `${label}: ${day.minutes} min de estudio` : `${label}: sin actividad`;
}

/** Heatmap de actividad estilo GitHub contributions (RF-85). SVG inline. */
export function Heatmap({ days, className }: { days: ActivityDay[]; className?: string }) {
  if (days.length === 0) return null;

  const firstDow = new Date(`${days[0]!.date}T00:00:00`).getDay();
  const columns = Math.ceil((firstDow + days.length) / 7);
  const grid: (ActivityDay | null)[][] = Array.from({ length: columns }, () =>
    Array<ActivityDay | null>(7).fill(null),
  );
  days.forEach((day, index) => {
    const cellIndex = firstDow + index;
    const col = Math.floor(cellIndex / 7);
    const row = cellIndex % 7;
    const column = grid[col];
    if (column) column[row] = day;
  });

  const width = columns * STEP;
  const height = 7 * STEP;

  return (
    <div className={cn('overflow-x-auto', className)}>
      <svg
        role="img"
        aria-label="Mapa de actividad de estudio de las últimas 12 semanas"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="min-w-max"
      >
        {grid.map((column, col) =>
          column.map((day, row) => {
            if (!day) return null;
            return (
              <rect
                key={`${col}-${row}`}
                x={col * STEP}
                y={row * STEP}
                width={CELL}
                height={CELL}
                rx={3}
                className={LEVEL_CLASSES[day.level]}
              >
                <title>{formatLabel(day)}</title>
              </rect>
            );
          }),
        )}
      </svg>
      <div className="mt-2 flex items-center gap-1.5 text-xs text-text-muted">
        <span>Menos</span>
        {([0, 1, 2, 3, 4] as const).map((level) => (
          <svg key={level} width={CELL} height={CELL} aria-hidden>
            <rect width={CELL} height={CELL} rx={3} className={LEVEL_CLASSES[level]} />
          </svg>
        ))}
        <span>Más</span>
      </div>
    </div>
  );
}
