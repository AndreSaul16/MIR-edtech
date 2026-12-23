import { cn } from '@/lib/utils/cn';
import { Avatar } from '@/components/ui/Avatar';
import type { MemberPresence, SessionParticipant } from '@/lib/schemas/social';

type PresenceEntry = MemberPresence | SessionParticipant;

export interface PresenceListProps {
  members: PresenceEntry[];
  className?: string;
}

const DOT_CLASSES: Record<PresenceEntry['presence'], string> = {
  online: 'bg-success',
  away: 'bg-warning',
  offline: 'bg-text-muted',
};

const LABEL: Record<PresenceEntry['presence'], string> = {
  online: 'En línea',
  away: 'Ausente',
  offline: 'Desconectado',
};

/** Lista de presencia en tiempo real de miembros de grupo o de una sesión (RF-33). */
export function PresenceList({ members, className }: PresenceListProps) {
  if (members.length === 0) return null;

  return (
    <ul className={cn('flex flex-col gap-2', className)}>
      {members.map((member) => (
        <li key={member.user_id} className="flex items-center gap-3">
          <span className="relative inline-flex">
            <Avatar name={member.display_name} size="sm" />
            <span
              aria-hidden
              className={cn(
                'absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-surface',
                DOT_CLASSES[member.presence],
              )}
            />
          </span>
          <span className="text-sm text-text">{member.display_name}</span>
          <span className="ml-auto text-xs text-text-muted">{LABEL[member.presence]}</span>
        </li>
      ))}
    </ul>
  );
}
