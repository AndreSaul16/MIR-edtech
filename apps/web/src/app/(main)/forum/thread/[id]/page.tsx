import type { Metadata } from 'next';
import { serverFetch } from '@/lib/api/server';
import { forumReplyListSchema, forumThreadSchema, type ForumThreadDetail } from '@/lib/schemas/social';
import { ThreadDetailShell } from '@/components/social/ThreadDetailShell';

export const metadata: Metadata = { title: 'Hilo de foro' };

interface ThreadPageProps {
  params: Promise<{ id: string }>;
}

export default async function ThreadPage({ params }: ThreadPageProps) {
  const { id } = await params;

  const [thread, repliesResult] = await Promise.all([
    serverFetch(`forum/threads/${id}`, forumThreadSchema),
    serverFetch(`forum/threads/${id}/replies`, forumReplyListSchema),
  ]);

  const initialDetail: ForumThreadDetail | null =
    thread !== null ? { thread, replies: repliesResult?.data ?? [] } : null;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <ThreadDetailShell threadId={id} initialDetail={initialDetail} />
    </div>
  );
}
