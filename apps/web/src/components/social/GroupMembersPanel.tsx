'use client';

import Link from 'next/link';
import { Radio, Users } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PresenceList } from '@/components/social/PresenceList';
import { useSocialStore } from '@/stores/socialStore';

export interface GroupMembersPanelProps {
  groupId: string;
  currentMembers: number;
  maxMembers: number;
}

/**
 * social-svc no expone un listado REST de miembros; la presencia en tiempo
 * real solo existe mientras hay una sesión colaborativa activa (RF-33).
 */
export function GroupMembersPanel({ groupId, currentMembers, maxMembers }: GroupMembersPanelProps) {
  const presence = useSocialStore((state) => state.presence);
  const online = Object.values(presence);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-text-muted">
        {currentMembers}/{maxMembers} miembros en el grupo
      </p>
      {online.length > 0 ? (
        <PresenceList members={online} />
      ) : (
        <EmptyState
          icon={Users}
          title="Sin presencia en vivo"
          description="Únete a una sesión colaborativa para ver quién está conectado ahora mismo."
          action={
            <Link
              href={`/groups/${groupId}/session`}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-button border border-border bg-surface-elevated px-4 text-sm font-medium text-text transition-colors hover:bg-surface"
            >
              <Radio className="size-4 text-accent" aria-hidden />
              Ir a sesión en vivo
            </Link>
          }
        />
      )}
    </div>
  );
}
