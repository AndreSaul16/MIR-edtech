'use client';

import { useState } from 'react';
import { Bell } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

/** Campana de notificaciones (placeholder — se conectará al notification-svc). */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const unread = 0;

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Notificaciones"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        className="relative flex size-10 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-surface hover:text-text"
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 ? (
          <span
            className="absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-danger px-1 text-xs font-semibold text-white"
            aria-hidden
          >
            {unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="menu"
          className={cn(
            'absolute right-0 z-20 mt-2 w-72 rounded-card border border-border bg-surface-elevated p-4 shadow-lg',
          )}
        >
          <p className="text-sm text-text-muted">No tienes notificaciones nuevas.</p>
        </div>
      ) : null}
    </div>
  );
}
