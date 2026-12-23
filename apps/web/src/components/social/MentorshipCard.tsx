'use client';

import { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/useToast';
import { requestMentorship } from '@/lib/api/social';
import type { Mentorship } from '@/lib/schemas/social';

export interface MentorshipCardProps {
  mentorship: Mentorship;
}

const STATUS_LABEL: Record<Mentorship['status'], string> = {
  active: 'Activa',
  completed: 'Completada',
  cancelled: 'Cancelada',
};

/** Tarjeta de mentoría médico→opositor: estado + acceso a agendar sesión. */
export function MentorshipCard({ mentorship }: MentorshipCardProps) {
  const { toast } = useToast();
  const [requesting, setRequesting] = useState(false);
  const [requested, setRequested] = useState(mentorship.status === 'active');

  const handleRequest = async () => {
    setRequesting(true);
    try {
      await requestMentorship({ mentee_id: 'me', specialty_id: mentorship.specialty_id });
      setRequested(true);
      toast({ title: 'Solicitud de mentoría enviada', variant: 'success' });
    } catch {
      toast({ title: 'No se pudo enviar la solicitud', variant: 'danger' });
    } finally {
      setRequesting(false);
    }
  };

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Avatar name={mentorship.mentor_display_name ?? 'Mentor'} />
        <div className="flex flex-col">
          <CardTitle className="text-base">{mentorship.mentor_display_name ?? 'Mentor MIR'}</CardTitle>
          {mentorship.mentor_specialty ? (
            <CardDescription>{mentorship.mentor_specialty}</CardDescription>
          ) : null}
        </div>
        <Badge variant={mentorship.status === 'active' ? 'success' : 'default'} className="ml-auto">
          {STATUS_LABEL[mentorship.status]}
        </Badge>
      </div>
      <CardContent className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-sm text-text-muted">
          <GraduationCap className="size-4" aria-hidden />
          Médico validador
        </span>
        <Button type="button" size="sm" variant="secondary" onClick={handleRequest} disabled={requesting || requested}>
          {requested ? 'Solicitada' : requesting ? 'Enviando…' : 'Solicitar mentoría'}
        </Button>
      </CardContent>
    </Card>
  );
}
