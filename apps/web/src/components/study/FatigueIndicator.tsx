import type { FatigueLevel } from '@/lib/schemas/study';
import { cn } from '@/lib/utils/cn';

const CONFIG: Record<FatigueLevel, { label: string; dot: string; ring: string; text: string }> = {
  green: {
    label: 'Descansado — buen momento para estudiar',
    dot: 'bg-fatigue-green',
    ring: 'ring-fatigue-green/30',
    text: 'text-fatigue-green',
  },
  amber: {
    label: 'Fatiga moderada — sesión ligera recomendada',
    dot: 'bg-fatigue-amber',
    ring: 'ring-fatigue-amber/30',
    text: 'text-fatigue-amber',
  },
  red: {
    label: 'Fatiga alta — considera descansar hoy',
    dot: 'bg-fatigue-red',
    ring: 'ring-fatigue-red/30',
    text: 'text-fatigue-red',
  },
};

/** Semáforo de fatiga adaptativa. Presentacional (Server Component). */
export function FatigueIndicator({ level }: { level: FatigueLevel }) {
  const { label, dot, ring, text } = CONFIG[level];
  return (
    <div
      role="status"
      aria-label={`Nivel de fatiga: ${label}`}
      className="flex items-center gap-3"
    >
      <span className={cn('flex size-4 rounded-full ring-4', dot, ring)} aria-hidden />
      <span className={cn('text-sm font-medium', text)}>{label}</span>
    </div>
  );
}
