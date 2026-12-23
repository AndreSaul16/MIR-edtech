import type { Metadata } from 'next';
import { serverFetch } from '@/lib/api/server';
import { groupSummarySchema } from '@/lib/schemas/social';
import { GroupDetailShell } from '@/components/social/GroupDetailShell';

export const metadata: Metadata = { title: 'Grupo' };

interface GroupPageProps {
  params: Promise<{ id: string }>;
}

// Server Component: intenta hidratar el resumen del grupo; el resto (feed,
// metas, chat, miembros) se resuelve en cliente con su propio fallback demo.
export default async function GroupPage({ params }: GroupPageProps) {
  const { id } = await params;
  const group = await serverFetch(`groups/${id}`, groupSummarySchema);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <GroupDetailShell groupId={id} initialGroup={group} />
    </div>
  );
}
