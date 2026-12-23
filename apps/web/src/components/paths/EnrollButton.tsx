'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, UserPlus } from 'lucide-react';
import { enrollInPath } from '@/lib/api/paths';
import { Button } from '@/components/ui/Button';

export interface EnrollButtonProps {
  pathId: string;
  initiallyEnrolled?: boolean;
}

/** CTA cliente: inscribe al usuario en un itinerario (idempotente en el backend). */
export function EnrollButton({ pathId, initiallyEnrolled = false }: EnrollButtonProps) {
  const router = useRouter();
  const [enrolled, setEnrolled] = useState(initiallyEnrolled);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleEnroll() {
    setLoading(true);
    setError(null);
    try {
      await enrollInPath(pathId);
      setEnrolled(true);
      router.refresh();
    } catch {
      setError('No se pudo completar la inscripción. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  }

  if (enrolled) {
    return (
      <Button variant="secondary" disabled className="cursor-default">
        <CheckCircle2 className="size-4 text-success" aria-hidden />
        Ya estás inscrito
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Button onClick={handleEnroll} disabled={loading}>
        <UserPlus className="size-4" aria-hidden />
        {loading ? 'Inscribiendo…' : 'Inscribirme en este itinerario'}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
