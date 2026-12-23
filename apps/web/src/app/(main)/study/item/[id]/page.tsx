import type { Metadata } from 'next';
import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { serverFetch } from '@/lib/api/server';
import { itemDetailSchema } from '@/lib/schemas/recommendation';
import { ItemView } from '@/components/study/ItemView';
import { EmptyState } from '@/components/ui/EmptyState';

export const metadata: Metadata = { title: 'Ítem' };

interface ItemPageProps {
  params: Promise<{ id: string }>;
}

// Server Component: hidrata el detalle del ítem (enunciado, opciones, explicación).
export default async function StudyItemPage({ params }: ItemPageProps) {
  const { id } = await params;
  const item = await serverFetch(`items/${id}`, itemDetailSchema);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className="font-display text-2xl font-bold text-text">Ítem</h1>

      {item ? (
        <ItemView item={item} />
      ) : (
        <EmptyState
          icon={FileQuestion}
          title="No se pudo cargar el ítem"
          description="Puede que estés sin conexión o que el ítem no exista. Vuelve a Hoy para continuar tu plan."
          action={
            <Link
              href="/today"
              className="inline-flex h-11 items-center rounded-button bg-primary px-5 font-medium text-primary-foreground hover:bg-primary-dark"
            >
              Volver a Hoy
            </Link>
          }
        />
      )}
    </div>
  );
}
