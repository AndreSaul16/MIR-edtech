'use client';

import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Button } from './Button';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Diálogo modal accesible construido sobre `<dialog>` nativo: foco atrapado y cierre con
 * Escape vienen gratis del navegador. El cierre por click en el fondo compara `event.target`
 * contra el propio elemento `dialog` (los clics en el contenido no llegan a ese target).
 */
export function Modal({ open, onClose, title, description, children, className }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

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
      aria-describedby={description ? descriptionId : undefined}
      className={cn(
        'm-auto max-h-[85vh] w-[calc(100vw-2rem)] max-w-lg animate-scale-in rounded-card border border-border bg-surface p-0 text-text',
        className,
      )}
    >
      <div className="flex flex-col gap-4 p-6">
        {title ? (
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 id={titleId} className="font-display text-lg font-semibold text-text">
                {title}
              </h2>
              {description ? (
                <p id={descriptionId} className="text-sm text-text-muted">
                  {description}
                </p>
              ) : null}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              aria-label="Cerrar"
              className="shrink-0 px-2"
            >
              <X className="size-5" aria-hidden />
            </Button>
          </div>
        ) : null}
        {children}
      </div>
    </dialog>
  );
}
