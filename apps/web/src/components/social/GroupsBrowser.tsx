'use client';

import { useEffect, useState } from 'react';
import { Plus, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/useToast';
import { GroupCard } from '@/components/social/GroupCard';
import { CreateGroupModal } from '@/components/social/CreateGroupModal';
import { listGroups, joinGroup, type CreateGroupInput } from '@/lib/api/social';
import { useSocialStore } from '@/stores/socialStore';
import type { GroupSummary } from '@/lib/schemas/social';

export interface GroupsBrowserProps {
  initialGroups: GroupSummary[];
  initialCursor: string | null;
  /** true si el Server Component no pudo resolver la lista (offline/sin sesión). */
  serverFailed?: boolean;
}

/** Hidrata el store una sola vez con lo que trajo el Server Component. */
export function GroupsBrowser({ initialGroups, initialCursor, serverFailed }: GroupsBrowserProps) {
  const groups = useSocialStore((state) => state.groups);
  const setGroups = useSocialStore((state) => state.setGroups);
  const upsertGroup = useSocialStore((state) => state.upsertGroup);
  const { toast } = useToast();

  const [cursor, setCursor] = useState(initialCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [initialLoading, setInitialLoading] = useState(false);

  useEffect(() => {
    if (initialGroups.length > 0 || !serverFailed) {
      setGroups(initialGroups);
      return;
    }
    // El Server Component no pudo cargar (sin sesión/offline): probamos el
    // fetch cliente, que cae a datos de demostración si el gateway no responde.
    setInitialLoading(true);
    listGroups()
      .then((page) => {
        setGroups(page.data);
        setCursor(page.next_cursor);
      })
      .catch(() => undefined)
      .finally(() => setInitialLoading(false));
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLoadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await listGroups(cursor);
      setGroups([...groups, ...page.data]);
      setCursor(page.next_cursor);
    } catch {
      toast({ title: 'No se pudo cargar más grupos', variant: 'danger' });
    } finally {
      setLoadingMore(false);
    }
  };

  const handleJoin = async (group: GroupSummary, inviteCode?: string) => {
    setJoiningId(group.id);
    try {
      await joinGroup(group.id, inviteCode);
      upsertGroup({ ...group, my_role: 'member', current_members: group.current_members + 1 });
      toast({ title: `Te uniste a ${group.name}`, variant: 'success' });
    } catch {
      toast({ title: 'No se pudo unir al grupo', variant: 'danger' });
    } finally {
      setJoiningId(null);
    }
  };

  const handleCreated = (
    result: { group_id: string; invite_code: string | null },
    input: CreateGroupInput,
  ) => {
    upsertGroup({
      id: result.group_id,
      name: input.name,
      description: input.description,
      visibility: input.visibility,
      current_members: 1,
      max_members: 50,
      created_by: 'me',
      created_at: new Date().toISOString(),
      my_role: 'admin',
    });
    setCreateOpen(false);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-text-muted">Encuentra opositores con tu mismo objetivo o crea tu propio grupo.</p>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" aria-hidden />
          Crear grupo
        </Button>
      </div>

      {initialLoading ? (
        <div className="flex justify-center py-10">
          <Spinner label="Cargando grupos" />
        </div>
      ) : groups.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Aún no hay grupos"
          description="Crea el primero e invita a tus compañeros de opo."
          action={
            <Button type="button" onClick={() => setCreateOpen(true)}>
              Crear grupo
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((group) => (
            <GroupCard
              key={group.id}
              group={group}
              onJoin={handleJoin}
              joinPending={joiningId === group.id}
            />
          ))}
        </div>
      )}

      {cursor ? (
        <div className="flex justify-center">
          <Button type="button" variant="secondary" onClick={handleLoadMore} disabled={loadingMore}>
            {loadingMore ? <Spinner size="sm" /> : null}
            Cargar más
          </Button>
        </div>
      ) : null}

      <CreateGroupModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={handleCreated} />
    </div>
  );
}
