'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarCheck, Layers, ClipboardList, Trophy, Box, Sparkles } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/today', label: 'Hoy', icon: CalendarCheck },
  { href: '/study/review', label: 'Repaso', icon: Layers },
  { href: '/exam', label: 'Examen', icon: ClipboardList },
  { href: '/tutor', label: 'Tutor IA', icon: Sparkles },
  { href: '/anatomy', label: 'Anatomía', icon: Box },
  { href: '/profile/personal-best', label: 'Récords', icon: Trophy },
];

export function MainNav() {
  const pathname = usePathname();

  return (
    <>
      {/* Barra lateral (desktop) */}
      <nav
        aria-label="Navegación principal"
        className="hidden w-56 shrink-0 flex-col gap-1 border-r border-border bg-surface p-4 md:flex"
      >
        <span className="mb-4 px-2 font-display text-lg font-bold text-text">MIR EdTech</span>
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-button px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-primary/15 text-primary'
                  : 'text-text-muted hover:bg-surface-elevated hover:text-text',
              )}
            >
              <Icon className="size-5" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Barra inferior (mobile) */}
      <nav
        aria-label="Navegación principal"
        className="fixed inset-x-0 bottom-0 z-10 flex items-center justify-around border-t border-border bg-surface/95 py-2 backdrop-blur md:hidden"
      >
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center gap-1 rounded-button px-3 py-1 text-xs font-medium',
                active ? 'text-primary' : 'text-text-muted',
              )}
            >
              <Icon className="size-5" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
