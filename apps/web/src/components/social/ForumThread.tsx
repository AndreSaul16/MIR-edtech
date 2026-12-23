import Link from 'next/link';
import { CheckCircle2, Eye, MessageCircle } from 'lucide-react';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import type { ForumThread as ForumThreadType } from '@/lib/schemas/social';

export interface ForumThreadProps {
  thread: ForumThreadType;
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short' }).format(new Date(iso));
}

/** Tarjeta de resumen de un hilo de foro en el listado (RF-35). */
export function ForumThread({ thread }: ForumThreadProps) {
  return (
    <Link href={`/forum/thread/${thread.id}`}>
      <Card className="flex flex-col gap-2 transition-colors hover:bg-surface-elevated">
        <div className="flex items-start justify-between gap-3">
          <CardTitle className="text-base">{thread.title}</CardTitle>
          {thread.is_resolved ? (
            <Badge variant="success" className="shrink-0">
              <CheckCircle2 className="size-3" aria-hidden />
              Resuelto
            </Badge>
          ) : (
            <Badge variant="warning" className="shrink-0">
              Abierto
            </Badge>
          )}
        </div>
        <CardDescription className="line-clamp-2">{thread.body}</CardDescription>
        <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
          {thread.specialty_name ? <Badge variant="outline">{thread.specialty_name}</Badge> : null}
          {thread.tags.map((tag) => (
            <Badge key={tag} variant="default">
              #{tag}
            </Badge>
          ))}
        </div>
        <div className="flex items-center gap-4 text-xs text-text-muted">
          <span>{thread.author_display_name ?? 'Usuario'}</span>
          <span>{formatDate(thread.created_at)}</span>
          <span className="ml-auto inline-flex items-center gap-1">
            <MessageCircle className="size-3.5" aria-hidden />
            {thread.reply_count}
          </span>
          <span className="inline-flex items-center gap-1">
            <Eye className="size-3.5" aria-hidden />
            {thread.view_count}
          </span>
        </div>
      </Card>
    </Link>
  );
}
