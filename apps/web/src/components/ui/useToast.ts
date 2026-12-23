'use client';

import { create } from 'zustand';

export type ToastVariant = 'default' | 'success' | 'warning' | 'danger';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  duration: number;
}

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  /** ms antes de auto-descartarse; usa 0 para requerir descarte manual. */
  duration?: number;
}

interface ToastStore {
  toasts: ToastItem[];
  show: (input: ToastInput) => string;
  dismiss: (id: string) => void;
}

const DEFAULT_DURATION_MS = 5000;

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  show: (input) => {
    const id = crypto.randomUUID();
    const item: ToastItem = {
      id,
      title: input.title,
      description: input.description,
      variant: input.variant ?? 'default',
      duration: input.duration ?? DEFAULT_DURATION_MS,
    };
    set((state) => ({ toasts: [...state.toasts, item] }));
    return id;
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
}));

/** Hook para disparar notificaciones toast desde cualquier client component. Renderízalas con `<Toaster />`. */
export function useToast() {
  const toast = useToastStore((state) => state.show);
  const dismiss = useToastStore((state) => state.dismiss);
  return { toast, dismiss };
}
