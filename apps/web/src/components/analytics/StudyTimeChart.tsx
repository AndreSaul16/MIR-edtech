import type { SpecialtyTime } from '@/lib/schemas/analytics';
import { cn } from '@/lib/utils/cn';

const BAR_CLASSES = [
  'fill-chart-1',
  'fill-chart-2',
  'fill-chart-3',
  'fill-chart-4',
  'fill-chart-5',
  'fill-chart-6',
];

const ROW_HEIGHT = 26;
const BAR_HEIGHT = 12;
const CHART_WIDTH = 300;
const LABEL_WIDTH = 96;

function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return rest > 0 ? `${hours} h ${rest} min` : `${hours} h`;
}

/** Distribución de tiempo de estudio por especialidad (RF-81). Bar chart SVG inline. */
export function StudyTimeChart({
  data,
  className,
}: {
  data: SpecialtyTime[];
  className?: string;
}) {
  if (data.length === 0) return null;

  const sorted = [...data].sort((a, b) => b.minutes - a.minutes);
  const maxMinutes = Math.max(...sorted.map((d) => d.minutes), 1);
  const barAreaWidth = CHART_WIDTH - LABEL_WIDTH;
  const height = sorted.length * ROW_HEIGHT;

  return (
    <div className={cn('overflow-x-auto', className)}>
      <svg
        role="img"
        aria-label="Distribución de tiempo de estudio por especialidad"
        viewBox={`0 0 ${CHART_WIDTH} ${height}`}
        className="min-w-full"
      >
        {sorted.map((item, index) => {
          const y = index * ROW_HEIGHT;
          const barWidth = (item.minutes / maxMinutes) * barAreaWidth;
          return (
            <g key={item.specialty}>
              <text
                x={0}
                y={y + ROW_HEIGHT / 2 + 4}
                className="fill-text-muted text-[9px]"
              >
                {item.specialty}
              </text>
              <rect
                x={LABEL_WIDTH}
                y={y + (ROW_HEIGHT - BAR_HEIGHT) / 2}
                width={Math.max(2, barWidth)}
                height={BAR_HEIGHT}
                rx={3}
                className={BAR_CLASSES[index % BAR_CLASSES.length]}
              >
                <title>
                  {item.specialty}: {formatMinutes(item.minutes)} ({Math.round(item.pct * 100)}%)
                </title>
              </rect>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
