'use client';

import { useState } from 'react';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { Switch } from '@/components/ui/Switch';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/useToast';
import { updateNotificationPreferences } from '@/lib/api/account';
import type { NotificationPreferences, NotificationType } from '@/lib/schemas/account';

const TYPE_LABELS: Record<NotificationType, string> = {
  review_due: 'Repasos vencidos',
  streak_danger: 'Racha en peligro',
  forum_reply: 'Respuestas en el foro',
  badge_earned: 'Nuevo logro',
  group_invite: 'Invitaciones a grupo',
  weekly_summary: 'Resumen semanal',
  improvement_detected: 'Auto-mejora detectada',
  record_broken: 'Récord personal superado',
};

const TYPES = Object.keys(TYPE_LABELS) as NotificationType[];

export interface SettingsSectionProps {
  initialPreferences: NotificationPreferences | null;
}

/** Ajustes de notificaciones por tipo y canal (push/email/in-app) — RF-61. */
export function SettingsSection({ initialPreferences }: SettingsSectionProps) {
  const { toast } = useToast();
  const [preferences, setPreferences] = useState<NotificationPreferences>(
    initialPreferences ?? {
      review_due: { push: true, email: false, in_app: true },
      streak_danger: { push: true, email: false, in_app: true },
      forum_reply: { push: false, email: false, in_app: true },
      badge_earned: { push: true, email: false, in_app: true },
      group_invite: { push: true, email: true, in_app: true },
      weekly_summary: { push: false, email: true, in_app: true },
      improvement_detected: { push: true, email: false, in_app: true },
      record_broken: { push: true, email: false, in_app: true },
      quiet_hours_start: null,
      quiet_hours_end: null,
    },
  );
  const [saving, setSaving] = useState(false);

  function toggle(type: NotificationType, channel: 'push' | 'email' | 'in_app') {
    setPreferences((prev) => ({
      ...prev,
      [type]: { ...prev[type], [channel]: !prev[type][channel] },
    }));
  }

  async function handleSave() {
    setSaving(true);
    try {
      const saved = await updateNotificationPreferences(preferences);
      setPreferences(saved);
      toast({ title: 'Preferencias guardadas', variant: 'success' });
    } catch {
      toast({ title: 'No se pudieron guardar las preferencias', variant: 'danger' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardTitle>Notificaciones</CardTitle>
      <CardDescription className="mb-4">
        Elige cómo quieres enterarte de cada evento. Respetamos tu fatiga y horario.
      </CardDescription>

      <div className="flex flex-col divide-y divide-border">
        {TYPES.map((type) => (
          <div key={type} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
            <span className="text-sm font-medium text-text">{TYPE_LABELS[type]}</span>
            <div className="flex flex-wrap gap-4">
              <Switch
                checked={preferences[type].push}
                onCheckedChange={() => toggle(type, 'push')}
                label="Push"
              />
              <Switch
                checked={preferences[type].email}
                onCheckedChange={() => toggle(type, 'email')}
                label="Email"
              />
              <Switch
                checked={preferences[type].in_app}
                onCheckedChange={() => toggle(type, 'in_app')}
                label="In-app"
              />
            </div>
          </div>
        ))}
      </div>

      <Button type="button" onClick={handleSave} disabled={saving} className="mt-4">
        {saving ? 'Guardando…' : 'Guardar preferencias'}
      </Button>
    </Card>
  );
}
