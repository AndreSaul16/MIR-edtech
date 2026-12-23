'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Globe, Lock, Radio, Ticket } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { Tabs } from '@/components/ui/Tabs';
import { GroupFeedPanel } from '@/components/social/GroupFeedPanel';
import { GoalTracker } from '@/components/social/GoalTracker';
import { GroupChat } from '@/components/social/GroupChat';
import { GroupMembersPanel } from '@/components/social/GroupMembersPanel';
import { getGroup } from '@/lib/api/social';
import type { GroupSummary } from '@/lib/schemas/social';

const VISIBILITY_ICON = { public: Globe, private: Lock, code: Ticket } as const;

export interface GroupDetailShellProps {
  groupId: string;
  initialGroup: GroupSummary | null;
}

export function GroupDetailShell({ groupId, initialGroup }: GroupDetailShellProps) {
  const [group, setGroup] = useState<GroupSummary | null>(initialGroup);
  const [loading, setLoading] = useState(initialGroup === null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (initialGroup !== null) return;
    let cancelled = false;
    getGroup(groupId)
      .then((result) => {
        if (!cancelled) setGroup(result);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (error || group === null) {
    return (
      <ErrorState
        title="No se pudo cargar el grupo"
        description="Comprueba tu conexión o vuelve al listado de grupos."
      />
    );
  }

  const VisibilityIcon = VISIBILITY_ICON[group.visibility];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href="/groups" className="inline-flex w-fit items-center gap-1.5 text-sm text-text-muted hover:text-text">
          <ArrowLeft className="size-4" aria-hidden />
          Grupos
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-bold text-text">{group.name}</h1>
          <Badge variant="outline">
            <VisibilityIcon className="size-3" aria-hidden />
            {group.visibility === 'public' ? 'Público' : group.visibility === 'private' ? 'Privado' : 'Por código'}
          </Badge>
          {group.specialty_name ? <Badge variant="primary">{group.specialty_name}</Badge> : null}
        </div>
        {group.description ? <p className="text-text-muted">{group.description}</p> : null}
        <Link
          href={`/groups/${groupId}/session`}
          className="mt-2 inline-flex w-fit items-center gap-2 rounded-button bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-dark"
        >
          <Radio className="size-4" aria-hidden />
          Iniciar sesión colaborativa
        </Link>
      </div>

      <Tabs
        items={[
          { value: 'feed', label: 'Feed', content: <GroupFeedPanel groupId={groupId} /> },
          { value: 'goals', label: 'Metas', content: <GoalTracker groupId={groupId} /> },
          { value: 'chat', label: 'Chat', content: <GroupChat groupId={groupId} /> },
          {
            value: 'members',
            label: 'Miembros',
            content: (
              <GroupMembersPanel
                groupId={groupId}
                currentMembers={group.current_members}
                maxMembers={group.max_members}
              />
            ),
          },
        ]}
      />
    </div>
  );
}
