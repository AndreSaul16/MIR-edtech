import type { Metadata } from 'next';
import { Map } from 'lucide-react';
import { KnowledgeMap } from '@/components/analytics/KnowledgeMap';

export const metadata: Metadata = { title: 'Mapa de conocimiento' };

// Server Component: shell + metadata. KnowledgeMap se autofetchea en cliente
// con fallback demo determinista (dkt-svc: GET /knowledge-map, ADR-008 BKT v1).
export default function KnowledgeMapPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 pb-8">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-text">
          <Map className="size-6 text-primary" aria-hidden />
          Mapa de conocimiento
        </h1>
        <p className="text-text-muted">
          Diagnóstico de dominio por especialidad (BKT v1, migrará a DKT neuronal con más datos).
        </p>
      </div>

      <KnowledgeMap />
    </div>
  );
}
