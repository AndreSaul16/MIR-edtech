import type { HTMLAttributes } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

type Variant = 'info' | 'success' | 'warning' | 'danger';

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  variant?: Variant;
  title?: string;
}

interface VariantConfig {
  icon: LucideIcon;
  classes: string;
}

const VARIANT_CONFIG: Record<Variant, VariantConfig> = {
  info: { icon: Info, classes: 'border-primary/30 bg-primary/10 text-primary' },
  success: { icon: CheckCircle2, classes: 'border-success/30 bg-success/10 text-success' },
  warning: { icon: AlertTriangle, classes: 'border-warning/30 bg-warning/10 text-warning' },
  danger: { icon: XCircle, classes: 'border-danger/30 bg-danger/10 text-danger' },
};

export function Alert({ variant = 'info', title, className, children, ...props }: AlertProps) {
  const { icon: Icon, classes } = VARIANT_CONFIG[variant];

  return (
    <div role="alert" className={cn('flex gap-3 rounded-card border p-4', classes, className)} {...props}>
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="flex flex-col gap-1 text-sm">
        {title ? <p className="font-semibold text-text">{title}</p> : null}
        <div className="text-text-muted">{children}</div>
      </div>
    </div>
  );
}
