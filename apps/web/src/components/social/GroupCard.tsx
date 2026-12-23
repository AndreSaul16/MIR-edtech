'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Globe, Lock, Ticket, Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { GroupSummary } from '@/lib/schemas/social';

const VISIBILITY_CONFIG = {
  public: { label: 'Público', icon: Globe },
  private: { label: 'Privado', icon: Lock },
  code: { label: 'Por código', icon: Ticket },
} as const;

export interface GroupCardProps {
  group: GroupSummary;
  onJoin?: (group: GroupSummary, inviteCode?: string) => void;
  joinPending?: boolean;
}

export function GroupCard({ group, onJoin, joinPending }: GroupCardProps) {
  const visibility = VISIBILITY_CONFIG[group.visibility];
  const VisibilityIcon = visibility.icon;
  const isMember = Boolean(group.my_role);
  const isFull = group.current_members >= group.max_members;
  const requiresCode = group.visibility === 'code';
  const [inviteCode, setInviteCode] = useState('');

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <CardTitle>{group.name}</CardTitle>
        <Badge variant={isMember ? 'primary' : 'default'} className="shrink-0">
          <VisibilityIcon className="size-3" aria-hidden />
          {visibility.label}
        </Badge>
      </div>
      {group.description ? <CardDescription>{group.description}</CardDescription> : null}
      <CardContent className="flex flex-wrap items-center gap-3 text-sm text-text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Users className="size-4" aria-hidden />
          {group.current_members}/{group.max_members} miembros
        </span>
        {group.specialty_name ? <Badge variant="outline">{group.specialty_name}</Badge> : null}
      </CardContent>

      {!isMember && requiresCode ? (
        <Input
          value={inviteCode}
          onChange={(event) => setInviteCode(event.target.value)}
          placeholder="Código de invitación"
          aria-label="Código de invitación"
        />
      ) : null}

      <div className="mt-1 flex gap-2">
        {isMember ? (
          <Link
            href={`/groups/${group.id}`}
            className="inline-flex h-9 flex-1 items-center justify-center rounded-button bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-dark"
          >
            Entrar
          </Link>
        ) : (
          <Button
            type="button"
            size="sm"
            className="flex-1"
            disabled={isFull || joinPending || (requiresCode && inviteCode.trim().length === 0)}
            onClick={() => onJoin?.(group, requiresCode ? inviteCode.trim() : undefined)}
          >
            {isFull ? 'Grupo completo' : joinPending ? 'Uniéndote…' : 'Unirse'}
          </Button>
        )}
      </div>
    </Card>
  );
}
