'use client';

import { useState } from 'react';
import { CheckCircle2, ThumbsDown, ThumbsUp } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';
import type { ForumReply as ForumReplyType } from '@/lib/schemas/social';

export interface ForumReplyProps {
  reply: ForumReplyType;
  /** true si el usuario actual es el autor del hilo (puede aceptar respuestas). */
  canAccept: boolean;
  onVote: (replyId: string, vote: 1 | -1) => void;
  onAccept: (replyId: string) => void;
  votePending?: boolean;
  acceptPending?: boolean;
}

/** Respuesta de foro con votación y marcado de aceptada (RF-35). */
export function ForumReply({ reply, canAccept, onVote, onAccept, votePending, acceptPending }: ForumReplyProps) {
  const [myVote, setMyVote] = useState<1 | -1 | 0>(reply.my_vote ?? 0);

  const handleVote = (vote: 1 | -1) => {
    const next = myVote === vote ? 0 : vote;
    setMyVote(next);
    onVote(reply.id, vote);
  };

  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-card border p-4',
        reply.is_accepted ? 'border-success/40 bg-success/5' : 'border-border bg-surface',
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Avatar name={reply.author_display_name ?? 'Usuario'} size="sm" />
          <span className="text-sm font-medium text-text">{reply.author_display_name ?? 'Usuario'}</span>
        </div>
        {reply.is_accepted ? (
          <Badge variant="success">
            <CheckCircle2 className="size-3" aria-hidden />
            Respuesta aceptada
          </Badge>
        ) : null}
      </div>
      <p className="text-sm text-text-muted">{reply.body}</p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-pressed={myVote === 1}
          disabled={votePending}
          onClick={() => handleVote(1)}
          className={cn(myVote === 1 && 'text-success')}
        >
          <ThumbsUp className="size-4" aria-hidden />
        </Button>
        <span className="text-sm font-medium text-text">{reply.upvotes}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-pressed={myVote === -1}
          disabled={votePending}
          onClick={() => handleVote(-1)}
          className={cn(myVote === -1 && 'text-danger')}
        >
          <ThumbsDown className="size-4" aria-hidden />
        </Button>
        {canAccept && !reply.is_accepted ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="ml-auto"
            disabled={acceptPending}
            onClick={() => onAccept(reply.id)}
          >
            Marcar como aceptada
          </Button>
        ) : null}
      </div>
    </div>
  );
}
