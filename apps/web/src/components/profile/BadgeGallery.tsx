import { Award } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Progress } from '@/components/ui/Progress';
import { Badge } from '@/components/ui/Badge';
import type { EarnedBadge, BadgeProgress } from '@/lib/schemas/account';

const CATEGORY_LABEL: Record<string, string> = {
  streak: 'Constancia',
  mastery: 'Dominio',
  community: 'Comunidad',
  simulacro: 'Simulacro',
  milestone: 'Hito',
  group: 'Grupo',
};

export interface BadgeGalleryProps {
  earned: EarnedBadge[];
  available: BadgeProgress[];
}

/** Galería de logros: ganados (con fecha) y disponibles (con progreso) — RF-37. */
export function BadgeGallery({ earned, available }: BadgeGalleryProps) {
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-semibold text-text">
          Logros conseguidos ({earned.length})
        </h2>
        {earned.length === 0 ? (
          <p className="text-sm text-text-muted">Aún no has ganado ningún logro. ¡Sigue estudiando!</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {earned.map((badge) => (
              <Card key={badge.id} className="flex items-start gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                  <Award className="size-5" aria-hidden />
                </span>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-semibold text-text">{badge.name}</span>
                    <Badge variant="outline">{CATEGORY_LABEL[badge.category] ?? badge.category}</Badge>
                  </div>
                  {badge.description ? (
                    <p className="text-xs text-text-muted">{badge.description}</p>
                  ) : null}
                  <p className="text-xs text-text-muted">
                    Conseguido el{' '}
                    {new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' }).format(
                      new Date(badge.earned_at),
                    )}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-semibold text-text">Por conseguir ({available.length})</h2>
        {available.length === 0 ? (
          <p className="text-sm text-text-muted">Has conseguido todos los logros disponibles.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {available.map((badge) => (
              <Card key={badge.id} className="flex flex-col gap-2 opacity-90">
                <div className="flex items-center gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-elevated text-text-muted">
                    <Award className="size-5" aria-hidden />
                  </span>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-semibold text-text">{badge.name}</span>
                      <Badge variant="outline">{CATEGORY_LABEL[badge.category] ?? badge.category}</Badge>
                    </div>
                    {badge.description ? (
                      <p className="text-xs text-text-muted">{badge.description}</p>
                    ) : null}
                  </div>
                </div>
                <Progress value={badge.progress * 100} label={`Progreso de ${badge.name}`} />
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
