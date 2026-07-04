import type { Metadata } from 'next';
import Link from 'next/link';
import { Box, ChevronRight } from 'lucide-react';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { getAnatomyModels } from '@/lib/anatomy/api';

export const metadata: Metadata = { title: 'Anatomía 3D' };

// Server Component: lista el catálogo de modelos anatómicos (anatomy-svc, con
// fallback al catálogo local si el backend no responde).
export default async function AnatomyIndexPage() {
  const models = await getAnatomyModels();
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold text-text">Anatomía 3D</h1>
        <p className="text-text-muted">
          Explora modelos interactivos. En dispositivos compatibles (Meta Quest, Apple Vision
          Pro, móviles con ARCore/ARKit) puedes proyectarlos en tu espacio con WebXR.
        </p>
      </div>

      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {models.map((model) => (
          <li key={model.id}>
            <Link
              href={`/anatomy/${model.id}`}
              className="block rounded-card focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Card className="transition-colors hover:bg-surface-elevated">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Box className="size-5 text-primary" aria-hidden />
                    <CardTitle>{model.name}</CardTitle>
                  </div>
                  <ChevronRight className="size-5 text-text-muted" aria-hidden />
                </div>
                <CardDescription className="mt-2">{model.description}</CardDescription>
                <p className="mt-3 text-xs text-text-muted">
                  {model.layers.length} capas · {model.structures.length} estructuras
                </p>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
