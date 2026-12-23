'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { Textarea } from '@/components/ui/Textarea';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/useToast';
import { ForumReply } from '@/components/social/ForumReply';
import { acceptReply, getForumThreadDetail, replyToThread, voteReply } from '@/lib/api/social';
import type { ForumThreadDetail } from '@/lib/schemas/social';

export interface ThreadDetailShellProps {
  threadId: string;
  initialDetail: ForumThreadDetail | null;
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso));
}

export function ThreadDetailShell({ threadId, initialDetail }: ThreadDetailShellProps) {
  const { toast } = useToast();
  const [detail, setDetail] = useState<ForumThreadDetail | null>(initialDetail);
  const [loading, setLoading] = useState(initialDetail === null);
  const [error, setError] = useState(false);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [votingId, setVotingId] = useState<string | null>(null);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  useEffect(() => {
    if (initialDetail !== null) return;
    let cancelled = false;
    getForumThreadDetail(threadId)
      .then((result) => {
        if (!cancelled) setDetail(result);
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
  }, [threadId]);

  const handleReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !detail) return;
    setSubmitting(true);
    try {
      const reply = await replyToThread(threadId, body);
      setDetail({ ...detail, replies: [...detail.replies, reply] });
      setDraft('');
    } catch {
      toast({ title: 'No se pudo publicar la respuesta', variant: 'danger' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVote = async (replyId: string, vote: 1 | -1) => {
    if (!detail) return;
    setVotingId(replyId);
    try {
      const upvotes = await voteReply(replyId, vote);
      setDetail({
        ...detail,
        replies: detail.replies.map((reply) => (reply.id === replyId ? { ...reply, upvotes } : reply)),
      });
    } catch {
      toast({ title: 'No se pudo registrar el voto', variant: 'danger' });
    } finally {
      setVotingId(null);
    }
  };

  const handleAccept = async (replyId: string) => {
    if (!detail) return;
    setAcceptingId(replyId);
    try {
      const acceptedId = await acceptReply(threadId, replyId);
      setDetail({
        thread: { ...detail.thread, is_resolved: true },
        replies: detail.replies.map((reply) => ({ ...reply, is_accepted: reply.id === acceptedId })),
      });
      toast({ title: 'Respuesta marcada como aceptada', variant: 'success' });
    } catch {
      toast({ title: 'No se pudo aceptar la respuesta', variant: 'danger' });
    } finally {
      setAcceptingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  if (error || detail === null) {
    return <ErrorState title="No se pudo cargar el hilo" description="Vuelve al foro e inténtalo de nuevo." />;
  }

  const { thread, replies } = detail;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/forum" className="inline-flex w-fit items-center gap-1.5 text-sm text-text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden />
        Foro
      </Link>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="font-display text-2xl font-bold text-text">{thread.title}</h1>
          {thread.is_resolved ? (
            <Badge variant="success">
              <CheckCircle2 className="size-3" aria-hidden />
              Resuelto
            </Badge>
          ) : (
            <Badge variant="warning">Abierto</Badge>
          )}
        </div>
        <p className="whitespace-pre-wrap text-text-muted">{thread.body}</p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
          {thread.specialty_name ? <Badge variant="outline">{thread.specialty_name}</Badge> : null}
          {thread.tags.map((tag) => (
            <Badge key={tag}>#{tag}</Badge>
          ))}
          <span className="ml-auto">
            {thread.author_display_name ?? 'Usuario'} · {formatDate(thread.created_at)}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-semibold text-text">
          {replies.length} {replies.length === 1 ? 'respuesta' : 'respuestas'}
        </h2>
        {replies.map((reply) => (
          <ForumReply
            key={reply.id}
            reply={reply}
            canAccept={!thread.is_resolved}
            onVote={handleVote}
            onAccept={handleAccept}
            votePending={votingId === reply.id}
            acceptPending={acceptingId === reply.id}
          />
        ))}
      </div>

      <form onSubmit={handleReply} className="flex flex-col gap-3">
        <Textarea
          label="Tu respuesta"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Comparte lo que sabes sobre esta duda…"
          rows={3}
        />
        <Button type="submit" className="self-end" disabled={submitting || draft.trim().length === 0}>
          {submitting ? 'Publicando…' : 'Responder'}
        </Button>
      </form>
    </div>
  );
}
