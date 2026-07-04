'use client';

import { useCallback, useRef, useState } from 'react';
import { Send, ShieldCheck, BookText, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';

interface Citation {
  chunk_id: string;
  source_id: string;
  title: string;
  snippet: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  nliVerified?: boolean;
  nliScore?: number;
  streaming?: boolean;
}

const PROXY = '/api/proxy';

/**
 * Chat del tutor IA con streaming SSE real (RAG + verificación NLI).
 *
 * EventSource solo admite GET, así que leemos el stream con fetch +
 * ReadableStream contra el BFF (`/api/proxy/tutor/...`), que reenvía el
 * text/event-stream del tutor-svc token a token.
 */
export function TutorChat({ userId }: { userId: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const conversationId = useRef<string | null>(null);

  const ensureConversation = useCallback(async (): Promise<string> => {
    if (conversationId.current) return conversationId.current;
    const res = await fetch(`${PROXY}/tutor/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId, title: 'Consulta al tutor' }),
    });
    if (!res.ok) throw new Error('No se pudo crear la conversación');
    const data = (await res.json()) as { id: string };
    conversationId.current = data.id;
    return data.id;
  }, [userId]);

  const send = useCallback(async () => {
    const question = input.trim();
    if (!question || busy) return;
    setError(null);
    setBusy(true);
    setInput('');
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: question },
      { role: 'assistant', content: '', streaming: true },
    ]);

    const patchLast = (patch: Partial<ChatMessage>) =>
      setMessages((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last && last.role === 'assistant') next[next.length - 1] = { ...last, ...patch };
        return next;
      });

    try {
      const cid = await ensureConversation();
      const res = await fetch(`${PROXY}/tutor/conversations/${cid}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: question, p_mastery_context: {} }),
      });
      if (!res.ok || !res.body) throw new Error(`Error ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let acc = '';

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';
        for (const evt of events) {
          const line = evt.split('\n').find((l) => l.startsWith('data:'));
          if (!line) continue;
          const payload = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
          switch (payload.type) {
            case 'chunk':
              acc += String(payload.content ?? '');
              patchLast({ content: acc });
              break;
            case 'citations':
              patchLast({ citations: payload.citations as Citation[] });
              break;
            case 'nli':
              patchLast({
                nliVerified: Boolean(payload.nli_verified),
                nliScore: Number(payload.score ?? 0),
              });
              break;
            case 'done':
              patchLast({ streaming: false });
              break;
          }
        }
      }
      patchLast({ streaming: false });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error de red');
      patchLast({ streaming: false });
    } finally {
      setBusy(false);
    }
  }, [input, busy, ensureConversation]);

  return (
    <div className="flex flex-col gap-4">
      <div
        className="flex min-h-[50vh] flex-col gap-4 rounded-card border border-border bg-surface p-4"
        aria-live="polite"
      >
        {messages.length === 0 && (
          <p className="m-auto max-w-md text-center text-text-muted">
            Pregunta cualquier duda MIR. El tutor responde anclado a fuentes con
            verificación anti-alucinación (NLI).
          </p>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={cn(
              'max-w-[85%] rounded-card px-4 py-3 text-sm',
              m.role === 'user'
                ? 'self-end bg-primary/15 text-text'
                : 'self-start bg-surface-elevated text-text',
            )}
          >
            <p className="whitespace-pre-wrap">
              {m.content}
              {m.streaming && <Loader2 className="ml-1 inline size-4 animate-spin" aria-label="generando" />}
            </p>
            {m.role === 'assistant' && !m.streaming && m.nliVerified !== undefined && (
              <div className="mt-2 flex items-center gap-2 text-xs">
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-button px-2 py-0.5',
                    m.nliVerified ? 'bg-primary/15 text-primary' : 'bg-danger/15 text-danger',
                  )}
                >
                  <ShieldCheck className="size-3.5" aria-hidden />
                  {m.nliVerified ? `NLI verificado (${m.nliScore?.toFixed(2)})` : 'Sin verificar'}
                </span>
              </div>
            )}
            {m.citations && m.citations.length > 0 && (
              <ul className="mt-2 flex flex-col gap-1 border-t border-border pt-2 text-xs text-text-muted">
                {m.citations.map((c, j) => (
                  <li key={c.chunk_id} className="flex gap-2">
                    <BookText className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    <span>
                      <span className="font-medium text-text">[{j + 1}] {c.title}</span> — {c.snippet}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Escribe tu duda MIR…"
          aria-label="Mensaje para el tutor"
          className="h-11 flex-1 rounded-button border border-border bg-surface px-4 text-text placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-accent"
        />
        <Button type="submit" disabled={busy || !input.trim()}>
          <Send className="size-4" aria-hidden />
          Enviar
        </Button>
      </form>
    </div>
  );
}
