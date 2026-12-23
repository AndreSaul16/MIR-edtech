'use client';

import { useEffect, useState } from 'react';
import { Target } from 'lucide-react';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Progress } from '@/components/ui/Progress';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { getGroupGoals } from '@/lib/api/social';
import type { GroupGoal, GroupGoalType } from '@/lib/schemas/social';

const TYPE_LABEL: Record<GroupGoalType, string> = {
  total_reviews: 'Repasos totales',
  members_pass_threshold: 'Miembros superan el umbral',
  streak_days: 'Días de racha',
  simulacros_completed: 'Simulacros completados',
};

const STATUS_VARIANT: Record<GroupGoal['status'], 'primary' | 'success' | 'danger' | 'default'> = {
  active: 'primary',
  completed: 'success',
  failed: 'danger',
  cancelled: 'default',
};

const STATUS_LABEL: Record<GroupGoal['status'], string> = {
  active: 'En curso',
  completed: 'Completada',
  failed: 'No alcanzada',
  cancelled: 'Cancelada',
};

export interface GoalTrackerProps {
  groupId: string;
}

/** Progreso agregado de las metas grupales cuantificables (RF-28). */
export function GoalTracker({ groupId }: GoalTrackerProps) {
  const [goals, setGoals] = useState<GroupGoal[] | null>(null);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(false);
    getGroupGoals(groupId)
      .then((result) => {
        if (!cancelled) setGoals(result);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [groupId, reloadKey]);

  if (error) {
    return <ErrorState onRetry={() => setReloadKey((key) => key + 1)} description="No se pudieron cargar las metas del grupo." />;
  }

  if (goals === null) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (goals.length === 0) {
    return (
      <EmptyState
        icon={Target}
        title="Sin metas activas"
        description="El grupo aún no ha definido una meta compartida."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {goals.map((goal) => (
        <Card key={goal.id} className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base">{TYPE_LABEL[goal.type]}</CardTitle>
              <CardDescription>
                {goal.progress}/{goal.target_value} · +{goal.reward_xp} XP
              </CardDescription>
            </div>
            <Badge variant={STATUS_VARIANT[goal.status]}>{STATUS_LABEL[goal.status]}</Badge>
          </div>
          <Progress
            value={goal.progress}
            max={goal.target_value}
            label={`Progreso de ${TYPE_LABEL[goal.type]}`}
          />
        </Card>
      ))}
    </div>
  );
}
