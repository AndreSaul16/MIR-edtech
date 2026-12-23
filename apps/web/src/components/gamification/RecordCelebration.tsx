'use client';

import { useEffect, useState } from 'react';
import { PartyPopper } from 'lucide-react';
import { getRecords } from '@/lib/api/gamification';
import type { PersonalRecord, RecordType } from '@/lib/schemas/gamification';
import { useGamificationStore } from '@/stores/gamificationStore';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

const RECORD_LABELS: Record<RecordType, string> = {
  streak_record: 'Nuevo récord de racha',
  best_week_hours: 'Nueva mejor semana',
  theta_milestone: 'Nuevo hito de habilidad',
  accuracy_record: 'Nuevo récord de precisión',
  xp_milestone: 'Nuevo hito de XP',
};

/**
 * Celebra un nuevo récord personal (ADR-010: auto-comparación, nunca contra otros
 * usuarios). Se monta en analytics/page.tsx — es el punto de entrada habitual del
 * dashboard, donde tiene más sentido detectar récords recién conseguidos.
 */
export function RecordCelebration() {
  const [record, setRecord] = useState<PersonalRecord | null>(null);
  const isRecordSeen = useGamificationStore((state) => state.isRecordSeen);
  const markRecordSeen = useGamificationStore((state) => state.markRecordSeen);

  useEffect(() => {
    let cancelled = false;
    getRecords()
      .then((records) => {
        if (cancelled) return;
        const unseen = records.find((r) => !isRecordSeen(r.id));
        if (unseen) setRecord(unseen);
      })
      .catch(() => {
        // Silencioso: la celebración es un extra, no debe romper el dashboard.
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleClose = () => {
    if (record) markRecordSeen(record.id);
    setRecord(null);
  };

  return (
    <Modal
      open={record !== null}
      onClose={handleClose}
      title={record ? RECORD_LABELS[record.type] : undefined}
    >
      {record ? (
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-accent/15 text-accent">
            <PartyPopper className="size-8" aria-hidden />
          </span>
          <div className="flex flex-col gap-1">
            <p className="font-display text-lg font-semibold text-text">{record.label}</p>
            {record.previous_best !== null ? (
              <p className="text-sm text-text-muted">Anterior récord: {record.previous_best}</p>
            ) : null}
            <p className="text-xs text-text-muted">
              Comparado con tu propio historial, no con otros usuarios.
            </p>
          </div>
          <Button type="button" onClick={handleClose} className="w-full">
            Seguir estudiando
          </Button>
        </div>
      ) : null}
    </Modal>
  );
}
