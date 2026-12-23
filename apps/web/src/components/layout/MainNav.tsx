'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Box,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  FileText,
  Layers,
  Map,
  MessageSquare,
  MoreHorizontal,
  Route,
  Search,
  Sparkles,
  TrendingUp,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Sheet } from '@/components/ui/Sheet';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Estudio',
    items: [
      { href: '/today', label: 'Hoy', icon: CalendarCheck },
      { href: '/study/review', label: 'Repaso', icon: Layers },
      { href: '/simulacro/start', label: 'Simulacro', icon: ClipboardList },
      { href: '/anatomy', label: 'Anatomía', icon: Box },
    ],
  },
  {
    title: 'IA & Contenido',
    items: [
      { href: '/tutor', label: 'Tutor IA', icon: Sparkles },
      { href: '/documents', label: 'Documentos', icon: FileText },
      { href: '/search', label: 'Buscar', icon: Search },
    ],
  },
  {
    title: 'Progreso',
    items: [
      { href: '/analytics', label: 'Analíticas', icon: TrendingUp },
      { href: '/knowledge-map', label: 'Mapa de conocimiento', icon: Map },
      { href: '/profile/personal-best', label: 'Récords', icon: Trophy },
    ],
  },
  {
    title: 'Comunidad',
    items: [
      { href: '/groups', label: 'Grupos', icon: Users },
      { href: '/forum', label: 'Foro', icon: MessageSquare },
    ],
  },
  {
    title: 'Cuenta',
    items: [
      { href: '/paths', label: 'Rutas', icon: Route },
      { href: '/profile', label: 'Perfil', icon: User },
      { href: '/billing', label: 'Facturación', icon: CreditCard },
    ],
  },
];

/** Accesos rápidos de la bottom-nav móvil; el resto vive tras el botón "Más". */
const MOBILE_PRIMARY_HREFS = ['/today', '/study/review', '/tutor', '/analytics'];

const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((section) => section.items);

const MOBILE_PRIMARY_ITEMS = MOBILE_PRIMARY_HREFS.map((href) =>
  ALL_NAV_ITEMS.find((item) => item.href === href),
).filter((item): item is NavItem => item !== undefined);

const MOBILE_MORE_SECTIONS = NAV_SECTIONS.map((section) => ({
  title: section.title,
  items: section.items.filter((item) => !MOBILE_PRIMARY_HREFS.includes(item.href)),
})).filter((section) => section.items.length > 0);

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MainNav() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <>
      {/* Barra lateral (desktop) */}
      <nav
        aria-label="Navegación principal"
        className="hidden w-60 shrink-0 flex-col gap-6 overflow-y-auto border-r border-border bg-surface p-4 md:flex"
      >
        <span className="px-2 font-display text-lg font-bold text-text">MIR EdTech</span>
        {NAV_SECTIONS.map((section) => (
          <div key={section.title} className="flex flex-col gap-1">
            <span className="px-3 text-xs font-semibold uppercase tracking-wide text-text-muted">
              {section.title}
            </span>
            {section.items.map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href);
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
          </div>
        ))}
      </nav>

      {/* Barra inferior (mobile) */}
      <nav
        aria-label="Navegación principal"
        className="fixed inset-x-0 bottom-0 z-10 flex items-center justify-around border-t border-border bg-surface/95 py-2 backdrop-blur md:hidden"
      >
        {MOBILE_PRIMARY_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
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
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          className="flex flex-col items-center gap-1 rounded-button px-3 py-1 text-xs font-medium text-text-muted"
        >
          <MoreHorizontal className="size-5" aria-hidden />
          Más
        </button>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} side="bottom" title="Más opciones">
        <div className="flex flex-col gap-5 pb-2">
          {MOBILE_MORE_SECTIONS.map((section) => (
            <div key={section.title} className="flex flex-col gap-1">
              <span className="px-1 text-xs font-semibold uppercase tracking-wide text-text-muted">
                {section.title}
              </span>
              {section.items.map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setMoreOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-button px-3 py-2.5 text-sm font-medium transition-colors',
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
            </div>
          ))}
        </div>
      </Sheet>
    </>
  );
}
