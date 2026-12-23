'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { MessageSquare } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useAuthStore } from '@/stores/authStore';
import { useConversationsStore } from '@/stores/conversationsStore';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export interface ConversationHistoryProps {
  /** Id de la conversación activa, para resaltarla en la lista. */
  activeConversationId?: string;
  className?: string;
}

/** Lista lateral de conversaciones previas del tutor, con enlace a cada una. */
export function ConversationHistory({ activeConversationId, className }: ConversationHistoryProps) {
  const email = useAuthStore((s) => s.user?.email);
  const { conversations, loading, fetchConversations } = useConversationsStore();

  useEffect(() => {
    void fetchConversations(email ?? 'anonymous');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);

  if (loading && conversations.length === 0) {
    return (
      <div className={cn('flex flex-col gap-2', className)}>
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <EmptyState
        icon={MessageSquare}
        title="Sin conversaciones"
        description="Tus conversaciones con el tutor aparecerán aquí."
        className={className}
      />
    );
  }

  return (
    <nav aria-label="Historial de conversaciones" className={cn('flex flex-col gap-1', className)}>
      {conversations.map((conversation) => (
        <Link
          key={conversation.id}
          href={`/tutor/${conversation.id}`}
          className={cn(
            'flex items-center gap-2 rounded-button px-3 py-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-accent',
            conversation.id === activeConversationId
              ? 'bg-primary/15 text-primary'
              : 'text-text-muted hover:bg-surface-elevated hover:text-text',
          )}
        >
          <MessageSquare className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{conversation.title ?? 'Consulta al tutor'}</span>
        </Link>
      ))}
    </nav>
  );
}
