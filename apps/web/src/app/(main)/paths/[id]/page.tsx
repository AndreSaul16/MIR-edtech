import type { Metadata } from 'next';
import Link from 'next/link';
import { Route } from 'lucide-react';
import { serverFetch } from '@/lib/api/server';
import { learningPathDetailResponseSchema } from '@/lib/schemas/paths';
import { ModuleList } from '@/components/paths/ModuleList';
import { PathProgress } from '@/components/paths/PathProgress';
import { EnrollButton } from '@/components/paths/EnrollButton';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';

export const metadata: Metadata = { title: 'Itinerario' };

interface PathDetailPageProps {
  params: Promise<{ id: string }>;
}

// Server Component: hidrata el detalle del itinerario + módulos.
export default async function PathDetailPage({ params }: PathDetailPageProps) {
  const { id } = await params;
  const detail = await serverFetch(`paths/${id}`, learningPathDetailResponseSchema);

  if (!detail) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <EmptyState
          icon={Route}
          title="No se pudo cargar el itinerario"
          description="Puede que estés sin conexión. Vuelve al catálogo e inténtalo de nuevo."
          action={
            <Link
              href="/paths"
              className="inline-flex h-11 items-center rounded-button bg-primary px-5 font-medium text-primary-foreground hover:bg-primary-dark"
            >
              Volver al catálogo
            </Link>
          }
        />
      </div>
    );
  }

  const { path, modules } = detail;
  const currentModuleId = modules.find((m) => !m.completed)?.id ?? null;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-2xl font-bold text-text">{path.title}</h1>
          {path.specialty ? <Badge variant="outline">{path.specialty}</Badge> : null}
        </div>
        <p className="text-text-muted">{path.description}</p>
      </div>

      <PathProgress modules={modules} />
      <EnrollButton pathId={path.id} initiallyEnrolled={path.enrolled ?? false} />
      <ModuleList modules={modules} currentModuleId={currentModuleId} />
    </div>
  );
}
