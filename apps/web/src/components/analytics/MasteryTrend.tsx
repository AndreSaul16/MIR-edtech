import type { MasteryTrendPoint } from '@/lib/schemas/analytics';
import { cn } from '@/lib/utils/cn';

const SERIES_CLASSES = [
  'stroke-chart-1',
  'stroke-chart-2',
  'stroke-chart-3',
  'stroke-chart-4',
  'stroke-chart-5',
  'stroke-chart-6',
];
const DOT_CLASSES = [
  'bg-chart-1',
  'bg-chart-2',
  'bg-chart-3',
  'bg-chart-4',
  'bg-chart-5',
  'bg-chart-6',
];

const VIEW_WIDTH = 300;
const VIEW_HEIGHT = 120;

/** Tendencia de p_mastery (DKT/BKT) por especialidad. Line chart SVG inline. */
export function MasteryTrend({
  points,
  className,
}: {
  points: MasteryTrendPoint[];
  className?: string;
}) {
  if (points.length === 0) return null;

  const specialties = Array.from(new Set(points.map((p) => p.specialty)));
  const dates = Array.from(new Set(points.map((p) => p.date))).sort();
  const xFor = (date: string) => {
    const index = dates.indexOf(date);
    return dates.length > 1 ? (index / (dates.length - 1)) * VIEW_WIDTH : VIEW_WIDTH / 2;
  };
  const yFor = (mastery: number) => VIEW_HEIGHT - mastery * VIEW_HEIGHT;

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="overflow-x-auto">
        <svg
          role="img"
          aria-label="Tendencia de dominio por especialidad a lo largo del tiempo"
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          className="min-w-full"
          preserveAspectRatio="none"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((mark) => (
            <line
              key={mark}
              x1={0}
              x2={VIEW_WIDTH}
              y1={yFor(mark)}
              y2={yFor(mark)}
              className="stroke-border"
              strokeWidth={1}
            />
          ))}
          {specialties.map((specialty, index) => {
            const seriesPoints = points
              .filter((p) => p.specialty === specialty)
              .sort((a, b) => a.date.localeCompare(b.date));
            const polyline = seriesPoints
              .map((p) => `${xFor(p.date)},${yFor(p.p_mastery)}`)
              .join(' ');
            return (
              <polyline
                key={specialty}
                points={polyline}
                fill="none"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                className={SERIES_CLASSES[index % SERIES_CLASSES.length]}
              />
            );
          })}
        </svg>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-text-muted">
        {specialties.map((specialty, index) => (
          <li key={specialty} className="flex items-center gap-1.5">
            <span
              className={cn('size-2.5 rounded-full', DOT_CLASSES[index % DOT_CLASSES.length])}
              aria-hidden
            />
            {specialty}
          </li>
        ))}
      </ul>
    </div>
  );
}
