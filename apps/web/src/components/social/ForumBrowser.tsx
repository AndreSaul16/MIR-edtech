'use client';

import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ForumThread } from '@/components/social/ForumThread';
import { NewThreadModal } from '@/components/social/NewThreadModal';
import { listForumThreads, type ListThreadsParams } from '@/lib/api/social';
import type { ForumThread as ForumThreadType } from '@/lib/schemas/social';

export interface ForumBrowserProps {
  initialThreads: ForumThreadType[];
  initialCursor: string | null;
  /** true si el Server Component no pudo resolver el listado (offline/sin sesión). */
  serverFailed?: boolean;
}

type StatusFilter = 'all' | 'open' | 'resolved';

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'open', label: 'Abiertos' },
  { value: 'resolved', label: 'Resueltos' },
];

export function ForumBrowser({ initialThreads, initialCursor, serverFailed }: ForumBrowserProps) {
  const [threads, setThreads] = useState(initialThreads);
  const [cursor, setCursor] = useState(initialCursor);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current && reloadKey === 0 && status === 'all' && !serverFailed) {
      isFirstRender.current = false;
      return;
    }
    isFirstRender.current = false;
    let cancelled = false;
    setLoading(true);
    setError(false);
    const params: ListThreadsParams = status === 'all' ? {} : { status };
    listForumThreads(params)
      .then((page) => {
        if (cancelled) return;
        setThreads(page.data);
        setCursor(page.next_cursor);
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
  }, [status, reloadKey]);

  const handleLoadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const params: ListThreadsParams = { cursor, ...(status === 'all' ? {} : { status }) };
      const page = await listForumThreads(params);
      setThreads((prev) => [...prev, ...page.data]);
      setCursor(page.next_cursor);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl options={STATUS_OPTIONS} value={status} onChange={(value) => setStatus(value as StatusFilter)} ariaLabel="Filtrar por estado" />
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" aria-hidden />
          Nueva pregunta
        </Button>
      </div>

      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : error ? (
        <ErrorState onRetry={() => setReloadKey((key) => key + 1)} description="No se pudo cargar el foro." />
      ) : threads.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="Sin hilos todavía"
          description="Sé el primero en preguntar."
          action={
            <Button type="button" onClick={() => setCreateOpen(true)}>
              Nueva pregunta
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {threads.map((thread) => (
            <ForumThread key={thread.id} thread={thread} />
          ))}
        </div>
      )}

      {cursor ? (
        <div className="flex justify-center">
          <Button type="button" variant="secondary" onClick={handleLoadMore} disabled={loadingMore}>
            Cargar más
          </Button>
        </div>
      ) : null}

      <NewThreadModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(thread) => {
          setThreads((prev) => [thread, ...prev]);
          setCreateOpen(false);
        }}
      />
    </div>
  );
}
