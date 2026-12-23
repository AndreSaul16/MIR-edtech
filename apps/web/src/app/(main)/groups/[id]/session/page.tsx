'use client';

import { use, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Clock, Send, WifiOff } from 'lucide-react';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { Alert } from '@/components/ui/Alert';
import { Input } from '@/components/ui/Input';
import { PresenceList } from '@/components/social/PresenceList';
import { SocialSocket, type SocialSocketState } from '@/lib/ws/client';
import { parseSocialWsEvent, type SocialWsEvent } from '@/lib/ws/events';
import {
  answerSessionItem,
  getCollaborativeSession,
  startCollaborativeSession,
} from '@/lib/api/social';
import { useSocialStore } from '@/stores/socialStore';
import type { CollaborativeSession, SessionAggregate } from '@/lib/schemas/social';

interface SessionPageProps {
  params: Promise<{ id: string }>;
}

interface LocalChatMessage {
  user_id: string;
  display_name: string;
  text: string;
  ts: string;
}

const WS_STATE_LABEL: Record<SocialSocketState, string> = {
  connecting: 'Conectando…',
  open: 'En vivo',
  reconnecting: 'Reconectando…',
  closed: 'Desconectado',
  degraded: 'Modo solo lectura (sin conexión en tiempo real)',
};

export default function CollaborativeSessionPage({ params }: SessionPageProps) {
  const { id: groupId } = use(params);
  const setPresenceList = useSocialStore((state) => state.setPresenceList);

  const [session, setSession] = useState<CollaborativeSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [wsState, setWsState] = useState<SocialSocketState>('connecting');
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lastAggregate, setLastAggregate] = useState<SessionAggregate | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [chat, setChat] = useState<LocalChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState('');

  const socketRef = useRef<SocialSocket<SocialWsEvent> | null>(null);
  const revealedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    let cancelled = false;

    const handleEvent = (event: SocialWsEvent) => {
      setSession((prev) => {
        if (!prev) return prev;
        switch (event.event) {
          case 'participant_joined':
            return {
              ...prev,
              participants: [...prev.participants.filter((p) => p.user_id !== event.participant.user_id), event.participant],
            };
          case 'participant_left':
            return { ...prev, participants: prev.participants.filter((p) => p.user_id !== event.user_id) };
          case 'item_revealed':
            setSelectedOption(null);
            setLastAggregate(null);
            revealedAtRef.current = Date.now();
            return {
              ...prev,
              current_item: { index: event.index, item: event.item, revealed_at: new Date().toISOString(), deadline_at: event.deadline_at },
            };
          case 'item_answered':
            return {
              ...prev,
              participants: prev.participants.map((p) =>
                p.user_id === event.user_id
                  ? { ...p, current_state: { item_index: event.item_index, answered: true } }
                  : p,
              ),
            };
          case 'results_aggregated':
            setLastAggregate(event.aggregate);
            return prev;
          case 'session_completed':
            return { ...prev, status: 'completed' };
          default:
            return prev;
        }
      });

      if (event.event === 'chat_message') {
        setChat((prev) => [...prev, { user_id: event.user_id, display_name: event.display_name, text: event.text, ts: event.ts }]);
      }
    };

    async function bootstrap() {
      setLoading(true);
      setError(false);
      try {
        const { session_id, ws_url } = await startCollaborativeSession(groupId, 'group_study', {
          mode: 'synchronized',
          total_items: 5,
          time_per_item_sec: 45,
        });
        const initial = await getCollaborativeSession(session_id, groupId);
        if (cancelled) return;
        setSession(initial);
        setPresenceList(initial.participants.map((p) => ({ user_id: p.user_id, display_name: p.display_name, presence: p.presence })));
        revealedAtRef.current = Date.now();

        if (ws_url) {
          const socket = new SocialSocket<SocialWsEvent>(ws_url, {
            parseEvent: parseSocialWsEvent,
            onEvent: handleEvent,
            onStateChange: setWsState,
          });
          socketRef.current = socket;
          socket.connect();
        } else {
          setWsState('degraded');
        }
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
      socketRef.current?.close();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId]);

  useEffect(() => {
    if (!session?.current_item) {
      setSecondsLeft(null);
      return;
    }
    const deadline = new Date(session.current_item.deadline_at).getTime();
    const tick = () => setSecondsLeft(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [session?.current_item]);

  const handleAnswer = async (optionId: string) => {
    if (!session?.current_item || submitting) return;
    setSelectedOption(optionId);
    setSubmitting(true);
    const responseTimeMs = Date.now() - revealedAtRef.current;
    try {
      const result = await answerSessionItem(session.id, {
        item_id: session.current_item.item.id,
        selected_option: optionId,
        response_time_ms: responseTimeMs,
      });
      setLastAggregate(result.aggregate);
      setSession((prev) => {
        if (!prev) return prev;
        if (!result.next_item) return { ...prev, status: 'completed', current_item: null };
        revealedAtRef.current = Date.now();
        return { ...prev, current_item: { index: result.next_item.index, item: result.next_item.item, revealed_at: new Date().toISOString(), deadline_at: result.next_item.deadline_at } };
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendChat = () => {
    const text = chatDraft.trim();
    if (!text) return;
    const sent = socketRef.current?.send({ action: 'chat_message', text });
    setChat((prev) => [...prev, { user_id: 'me', display_name: 'Tú', text: sent ? text : `${text} (sin conexión)`, ts: new Date().toISOString() }]);
    setChatDraft('');
  };

  if (loading) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 py-16">
        <Spinner size="lg" />
        <p className="text-text-muted">Preparando sesión colaborativa…</p>
      </div>
    );
  }

  if (error || session === null) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 py-16 text-center">
        <p className="text-text-muted">No se pudo iniciar la sesión colaborativa.</p>
        <Link href={`/groups/${groupId}`} className="text-sm font-medium text-primary hover:underline">
          Volver al grupo
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <Link href={`/groups/${groupId}`} className="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-text">
          <ArrowLeft className="size-4" aria-hidden />
          Grupo
        </Link>
        <Badge variant={wsState === 'open' ? 'success' : wsState === 'degraded' ? 'warning' : 'default'}>
          {wsState !== 'open' && wsState !== 'connecting' ? <WifiOff className="size-3" aria-hidden /> : null}
          {WS_STATE_LABEL[wsState]}
        </Badge>
      </div>

      {wsState === 'degraded' ? (
        <Alert variant="warning" title="Sesión en modo solo lectura">
          No hay conexión en tiempo real con el resto del grupo; puedes seguir respondiendo y verás
          resultados de demostración.
        </Alert>
      ) : null}

      <PresenceList members={session.participants} />

      {session.status === 'completed' || session.current_item === null ? (
        <Card className="flex flex-col items-center gap-3 py-10 text-center">
          <CheckCircle2 className="size-10 text-success" aria-hidden />
          <CardTitle>Sesión completada</CardTitle>
          <CardDescription>Buen trabajo. Los resultados se han añadido al grupo.</CardDescription>
          <Link
            href={`/groups/${groupId}`}
            className="mt-2 inline-flex h-10 items-center justify-center rounded-button bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary-dark"
          >
            Volver al grupo
          </Link>
        </Card>
      ) : (
        <Card className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <CardDescription>Pregunta {session.current_item.index + 1}</CardDescription>
            {secondsLeft !== null ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-text-muted">
                <Clock className="size-4" aria-hidden />
                {secondsLeft}s
              </span>
            ) : null}
          </div>
          <CardTitle className="text-base font-normal text-text">{session.current_item.item.stem}</CardTitle>
          <div className="flex flex-col gap-2">
            {session.current_item.item.options.map((option) => {
              const selected = selectedOption === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={submitting || selectedOption !== null}
                  onClick={() => handleAnswer(option.id)}
                  className={`rounded-button border px-4 py-3 text-left text-sm transition-colors disabled:cursor-not-allowed ${
                    selected
                      ? 'border-primary bg-primary/10 text-text'
                      : 'border-border bg-surface-elevated text-text hover:bg-surface disabled:opacity-60'
                  }`}
                >
                  {option.text}
                </button>
              );
            })}
          </div>
          {lastAggregate ? (
            <CardContent className="rounded-button bg-surface-elevated p-3 text-sm text-text-muted">
              {lastAggregate.correct_count}/{lastAggregate.total} acertaron · tiempo medio{' '}
              {Math.round(lastAggregate.avg_time_ms / 1000)}s
            </CardContent>
          ) : null}
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <CardTitle className="text-base">Chat de la sesión</CardTitle>
        <div className="flex max-h-48 flex-col gap-2 overflow-y-auto">
          {chat.length === 0 ? (
            <p className="text-sm text-text-muted">Sin mensajes todavía.</p>
          ) : (
            chat.map((message, index) => (
              <p key={`${message.user_id}-${index}`} className="text-sm text-text">
                <span className="font-medium">{message.display_name}: </span>
                <span className="text-text-muted">{message.text}</span>
              </p>
            ))
          )}
        </div>
        <div className="flex gap-2">
          <Input
            value={chatDraft}
            onChange={(event) => setChatDraft(event.target.value)}
            placeholder="Escribe al grupo…"
            aria-label="Mensaje de la sesión"
            className="flex-1"
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                handleSendChat();
              }
            }}
          />
          <Button type="button" onClick={handleSendChat} disabled={chatDraft.trim().length === 0} aria-label="Enviar">
            <Send className="size-4" aria-hidden />
          </Button>
        </div>
      </Card>
    </div>
  );
}
