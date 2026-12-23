import type { ReactNode } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Card } from './Card';

export interface StatCardTrend {
  value: number;
  label?: string;
}

export interface StatCardProps {
  label: string;
  value: ReactNode;
  icon?: LucideIcon;
  trend?: StatCardTrend;
  className?: string;
}

/** Tarjeta de KPI para dashboards (analíticas, progreso, récords). */
export function StatCard({ label, value, icon: Icon, trend, className }: StatCardProps) {
  const isPositive = trend !== undefined && trend.value >= 0;

  return (
    <Card className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-text-muted">{label}</span>
        {Icon ? <Icon className="size-5 text-primary" aria-hidden /> : null}
      </div>
      <span className="font-display text-3xl font-bold text-text">{value}</span>
      {trend ? (
        <span
          className={cn(
            'inline-flex w-fit items-center gap-1 text-xs font-medium',
            isPositive ? 'text-success' : 'text-danger',
          )}
        >
          {isPositive ? (
            <TrendingUp className="size-3.5" aria-hidden />
          ) : (
            <TrendingDown className="size-3.5" aria-hidden />
          )}
          {Math.abs(trend.value)}% {trend.label ?? ''}
        </span>
      ) : null}
    </Card>
  );
}
