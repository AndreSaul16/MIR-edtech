import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import type { Trend } from '@/lib/schemas/personalBest';
import { cn } from '@/lib/utils/cn';

const CONFIG: Record<Trend, { label: string; className: string; Icon: typeof TrendingUp }> = {
  improving: { label: 'Mejorando', className: 'bg-success/15 text-success', Icon: TrendingUp },
  stable: { label: 'Estable', className: 'bg-surface-elevated text-text-muted', Icon: Minus },
  declining: { label: 'A la baja', className: 'bg-warning/15 text-warning', Icon: TrendingDown },
};

export function TrendBadge({ trend }: { trend: Trend }) {
  const { label, className, Icon } = CONFIG[trend];
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium', className)}
    >
      <Icon className="size-4" aria-hidden />
      {label}
    </span>
  );
}
