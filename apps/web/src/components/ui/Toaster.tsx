'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useToastStore } from './useToast';
import { Toast } from './Toast';

/** Monta una vez en el layout raíz. Renderiza los toasts activos vía portal a `document.body`. */
export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return createPortal(
    <div
      aria-label="Notificaciones"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6 md:left-auto md:right-6 md:items-end"
    >
      {toasts.map((toastItem) => (
        <Toast key={toastItem.id} {...toastItem} />
      ))}
    </div>,
    document.body,
  );
}
