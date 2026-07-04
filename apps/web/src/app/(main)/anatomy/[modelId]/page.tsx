import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { AnatomyViewer } from '@/components/anatomy/AnatomyViewer';
import { ANATOMY_MODELS, getAnatomyModel } from '@/lib/anatomy/models';
import { getAnatomyModelById } from '@/lib/anatomy/api';

interface PageProps {
  params: Promise<{ modelId: string }>;
}

// Pre-genera las rutas de los modelos del catálogo estático.
export function generateStaticParams() {
  return ANATOMY_MODELS.map((model) => ({ modelId: model.id }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { modelId } = await params;
  const model = getAnatomyModel(modelId);
  return { title: model ? `Anatomía · ${model.name}` : 'Anatomía 3D' };
}

// Server Component: resuelve el modelo (anatomy-svc con fallback al mock) y
// delega el render 3D al visor cliente.
export default async function AnatomyModelPage({ params }: PageProps) {
  const { modelId } = await params;
  const model = await getAnatomyModelById(modelId);
  if (!model) notFound();

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <Link
          href="/anatomy"
          aria-label="Volver al catálogo de anatomía"
          className="rounded-button p-2 text-text-muted transition-colors hover:bg-surface-elevated hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <div>
          <h1 className="font-display text-xl font-bold text-text">{model.name}</h1>
          <p className="text-sm text-text-muted">{model.description}</p>
        </div>
      </div>

      <AnatomyViewer model={model} />
    </div>
  );
}
