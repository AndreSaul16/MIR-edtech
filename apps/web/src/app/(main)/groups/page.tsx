import type { Metadata } from 'next';
import { Users } from 'lucide-react';
import { serverFetch } from '@/lib/api/server';
import { groupListSchema, type GroupList } from '@/lib/schemas/social';
import { GroupsBrowser } from '@/components/social/GroupsBrowser';
import { MentorshipCard } from '@/components/social/MentorshipCard';
import { demoMentors } from '@/lib/api/social';

export const metadata: Metadata = { title: 'Grupos' };

// Server Component: hidrata la primera página de grupos y delega interacción al cliente.
export default async function GroupsPage() {
  const page: GroupList | null = await serverFetch('groups', groupListSchema);
  const mentors = demoMentors();

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-text">
          <Users className="size-6 text-primary" aria-hidden />
          Grupos de estudio
        </h1>
      </div>

      <GroupsBrowser
        initialGroups={page?.data ?? []}
        initialCursor={page?.next_cursor ?? null}
        serverFailed={page === null}
      />

      <div className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-semibold text-text">Mentoría destacada</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {mentors.map((mentorship) => (
            <MentorshipCard key={mentorship.id} mentorship={mentorship} />
          ))}
        </div>
      </div>
    </div>
  );
}
