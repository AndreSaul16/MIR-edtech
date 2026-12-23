import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Award } from 'lucide-react';
import { serverFetch } from '@/lib/api/server';
import { badgesResponseSchema, type BadgesResponse } from '@/lib/schemas/account';
import { BadgeGallery } from '@/components/profile/BadgeGallery';
import { EmptyState } from '@/components/ui/EmptyState';

export const metadata: Metadata = { title: 'Mis logros' };

// Server Component: render estático de la galería de logros desde gamification-svc.
export default async function BadgesPage() {
  const data: BadgesResponse | null = await serverFetch('me/badges', badgesResponseSchema);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href="/profile" className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text">
          <ArrowLeft className="size-4" aria-hidden />
          Volver al perfil
        </Link>
        <h1 className="font-display text-2xl font-bold text-text">Mis logros</h1>
        <p className="text-text-muted">Constancia, dominio de especialidad y ayuda a la comunidad.</p>
      </div>

      {data ? (
        <BadgeGallery earned={data.earned} available={data.available} />
      ) : (
        <EmptyState
          icon={Award}
          title="No se pudieron cargar tus logros"
          description="Comprueba tu conexión. Tus logros seguirán acumulándose mientras estudias."
        />
      )}
    </div>
  );
}
