import type { Metadata } from 'next';
import { z } from 'zod';
import { Sparkles } from 'lucide-react';
import { serverFetch } from '@/lib/api/server';
import { conversationMessageSchema } from '@/lib/schemas/conversations';
import { getConversationMessages, DEMO_CONVERSATION_ID } from '@/lib/api/conversations';
import { ConversationHistory } from '@/components/tutor/ConversationHistory';
import { ConversationChat } from '@/components/tutor/ConversationChat';
import { EmptyState } from '@/components/ui/EmptyState';

interface ConversationPageProps {
  params: Promise<{ conversationId: string }>;
}

export const metadata: Metadata = { title: 'Conversación con el tutor' };

// Server Component: hidrata el historial de mensajes de una conversación del tutor y
// delega la interacción (envío de nuevos mensajes vía SSE) a un componente cliente.
export default async function ConversationPage({ params }: ConversationPageProps) {
  const { conversationId } = await params;

  let messages = await serverFetch(
    `tutor/conversations/${conversationId}/messages`,
    z.array(conversationMessageSchema),
  );

  // serverFetch requiere sesión (cookie JWT); si no hay token o el gateway no responde,
  // intentamos el mismo fallback demo que usan los clientes del tutor.
  if (messages === null && conversationId === DEMO_CONVERSATION_ID) {
    messages = await getConversationMessages(conversationId).catch(() => null);
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 lg:flex-row">
      <aside className="flex flex-col gap-3 lg:w-64 lg:shrink-0">
        <h2 className="font-display text-sm font-semibold text-text">Conversaciones</h2>
        <ConversationHistory activeConversationId={conversationId} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-text">
            <Sparkles className="size-6 text-primary" aria-hidden />
            Conversación con el tutor
          </h1>
          <p className="text-text-muted">
            Respuestas ancladas a fuentes oficiales con citas trazables y verificación NLI.
          </p>
        </div>

        {messages === null ? (
          <EmptyState
            title="Conversación no disponible"
            description="No se pudo cargar el historial. Puede que la conversación no exista o que el servidor no responda."
          />
        ) : (
          <ConversationChat conversationId={conversationId} initialMessages={messages} />
        )}
      </div>
    </div>
  );
}
