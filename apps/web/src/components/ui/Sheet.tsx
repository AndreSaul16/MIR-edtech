'use client';

import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Button } from './Button';

type Side = 'left' | 'right' | 'bottom';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  side?: Side;
  title?: string;
  children: ReactNode;
  className?: string;
}

const SIDE_CLASSES: Record<Side, string> = {
  left: 'inset-y-0 left-0 mr-auto h-dvh max-h-none w-full max-w-xs rounded-l-none animate-slide-in-left',
  right: 'inset-y-0 right-0 ml-auto h-dvh max-h-none w-full max-w-xs rounded-r-none animate-slide-in-right',
  bottom:
    'inset-x-0 bottom-0 mt-auto max-h-[85vh] w-full max-w-none rounded-b-none animate-slide-in-bottom',
};

/** Drawer lateral/inferior sobre `<dialog>` nativo: mismo foco atrapado + Escape que Modal. */
export function Sheet({ open, onClose, side = 'right', title, children, className }: SheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    const handleClose = () => onClose();

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
    };
  }, [onClose]);

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      onClick={handleBackdropClick}
      aria-labelledby={title ? titleId : undefined}
      className={cn(
        'fixed m-0 flex flex-col gap-4 rounded-card border border-border bg-surface p-5 text-text',
        SIDE_CLASSES[side],
        className,
      )}
    >
      {title ? (
        <div className="flex shrink-0 items-center justify-between gap-4">
          <h2 id={titleId} className="font-display text-lg font-semibold text-text">
            {title}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Cerrar"
            className="px-2"
          >
            <X className="size-5" aria-hidden />
          </Button>
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </dialog>
  );
}
