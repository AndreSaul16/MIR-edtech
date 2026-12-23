import type { Metadata } from 'next';
import { serverFetch } from '@/lib/api/server';
import { pathsListResponseSchema } from '@/lib/schemas/paths';
import { PathsCatalog } from '@/components/paths/PathsCatalog';
import { RecommendedStrip } from '@/components/paths/RecommendedStrip';

export const metadata: Metadata = { title: 'Itinerarios' };

// Server Component: hidrata el catálogo inicial; el filtrado se refina client-side.
export default async function PathsPage() {
  const initialData = await serverFetch('paths', pathsListResponseSchema);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold text-text">Itinerarios de aprendizaje</h1>
        <p className="text-text-muted">
          Rutas guiadas por especialidad con módulos secuenciales y prerrequisitos.
        </p>
      </div>

      <RecommendedStrip />
      <PathsCatalog initialData={initialData} />
    </div>
  );
}
