import type { Metadata } from 'next';
import { MessageSquare } from 'lucide-react';
import { serverFetch } from '@/lib/api/server';
import { forumThreadListSchema, type ForumThreadList } from '@/lib/schemas/social';
import { ForumBrowser } from '@/components/social/ForumBrowser';

export const metadata: Metadata = { title: 'Foro' };

// Server Component: hidrata la primera página de hilos; filtros y paginación son cliente.
export default async function ForumPage() {
  const page: ForumThreadList | null = await serverFetch('forum/threads', forumThreadListSchema);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-text">
          <MessageSquare className="size-6 text-primary" aria-hidden />
          Foro
        </h1>
        <p className="text-text-muted">Preguntas y respuestas de la comunidad, organizadas por especialidad.</p>
      </div>

      <ForumBrowser
        initialThreads={page?.data ?? []}
        initialCursor={page?.next_cursor ?? null}
        serverFailed={page === null}
      />
    </div>
  );
}
