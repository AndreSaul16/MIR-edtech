import type { HTMLAttributes } from 'react';
import { User } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

type Size = 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<Size, string> = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-14 text-lg',
};

export interface AvatarProps extends HTMLAttributes<HTMLSpanElement> {
  src?: string | null;
  name?: string;
  size?: Size;
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function Avatar({ src, name, size = 'md', className, ...props }: AvatarProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-elevated font-semibold text-text',
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatar puede venir de URL dinámica externa
        <img src={src} alt={name ?? ''} className="size-full object-cover" />
      ) : name ? (
        <span aria-hidden>{getInitials(name)}</span>
      ) : (
        <User className="size-1/2 text-text-muted" aria-hidden />
      )}
      {!src && name ? <span className="sr-only">{name}</span> : null}
    </span>
  );
}
