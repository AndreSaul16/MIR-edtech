'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/useToast';
import { getGroupMessages, sendGroupMessage } from '@/lib/api/social';
import { useSocialStore } from '@/stores/socialStore';

export interface GroupChatProps {
  groupId: string;
}

function formatTime(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

/** Chat de grupo con paginación e historial persistido (RF-30). */
export function GroupChat({ groupId }: GroupChatProps) {
  const messages = useSocialStore((state) => state.messages[groupId] ?? []);
  const setMessages = useSocialStore((state) => state.setMessages);
  const addMessage = useSocialStore((state) => state.addMessage);
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    getGroupMessages(groupId)
      .then((page) => {
        if (!cancelled) setMessages(groupId, page.data);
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
  }, [groupId, reloadKey]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const message = await sendGroupMessage(groupId, body);
      addMessage(groupId, message);
      setDraft('');
    } catch {
      toast({ title: 'No se pudo enviar el mensaje', variant: 'danger' });
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-14 w-2/3" />
        <Skeleton className="h-14 w-1/2 self-end" />
      </div>
    );
  }

  if (error) {
    return <ErrorState onRetry={() => setReloadKey((key) => key + 1)} description="No se pudo cargar el chat del grupo." />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex max-h-96 min-h-40 flex-col gap-3 overflow-y-auto rounded-card border border-border bg-surface p-4">
        {messages.length === 0 ? (
          <EmptyState icon={MessageSquare} title="Sin mensajes todavía" description="Rompe el hielo con el grupo." />
        ) : (
          messages.map((message) => (
            <div key={message.id} className="flex items-start gap-2.5">
              <Avatar name={message.author_display_name ?? 'Miembro'} size="sm" />
              <div className="flex flex-col">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-medium text-text">
                    {message.author_display_name ?? 'Miembro'}
                  </span>
                  <span className="text-xs text-text-muted">{formatTime(message.created_at)}</span>
                </div>
                <p className="text-sm text-text-muted">{message.body}</p>
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSubmit} className="flex items-end gap-2">
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Escribe un mensaje…"
          rows={1}
          maxLength={2000}
          aria-label="Mensaje para el grupo"
          className="flex-1"
        />
        <Button type="submit" disabled={sending || draft.trim().length === 0} aria-label="Enviar mensaje">
          <Send className="size-4" aria-hidden />
        </Button>
      </form>
    </div>
  );
}
