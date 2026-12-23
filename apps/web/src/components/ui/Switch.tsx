'use client';

import { useId } from 'react';
import { cn } from '@/lib/utils/cn';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function Switch({ checked, onCheckedChange, label, disabled, id, className }: SwitchProps) {
  const generatedId = useId();
  const switchId = id ?? generatedId;

  return (
    <div className={cn('flex items-center gap-3', className)}>
      <button
        type="button"
        role="switch"
        id={switchId}
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full border transition-colors',
          'focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50',
          checked ? 'border-transparent bg-primary' : 'border-border bg-surface-elevated',
        )}
      >
        <span
          className={cn(
            'block size-5 translate-x-0.5 rounded-full bg-white transition-transform',
            checked && 'translate-x-[22px]',
          )}
        />
      </button>
      {label ? (
        <label htmlFor={switchId} className="text-sm font-medium text-text">
          {label}
        </label>
      ) : null}
    </div>
  );
}
