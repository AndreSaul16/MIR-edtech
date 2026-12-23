'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CreditCard, GraduationCap } from 'lucide-react';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/useToast';
import { openBillingPortal, applyForScholarship } from '@/lib/api/billing';
import { ApiError } from '@/lib/api/client';
import { scholarshipApplyInputSchema } from '@/lib/schemas/billing';
import type { Subscription, Tier } from '@/lib/schemas/billing';

const STATUS_LABEL: Record<Subscription['status'], string> = {
  active: 'Activa',
  trialing: 'En prueba',
  past_due: 'Pago pendiente',
  cancelled: 'Cancelada',
  expired: 'Expirada',
};

const STATUS_VARIANT: Record<Subscription['status'], 'success' | 'warning' | 'danger' | 'default'> = {
  active: 'success',
  trialing: 'success',
  past_due: 'warning',
  cancelled: 'danger',
  expired: 'danger',
};

export interface SubscriptionStatusProps {
  subscription: Subscription;
  tier: Tier;
}

/** Estado de la suscripción actual, portal de Stripe y solicitud de beca (RF-77/78). */
export function SubscriptionStatus({ subscription, tier }: SubscriptionStatusProps) {
  const { toast } = useToast();
  const [portalLoading, setPortalLoading] = useState(false);
  const [scholarshipOpen, setScholarshipOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  async function handlePortal() {
    setPortalLoading(true);
    try {
      const { portal_url } = await openBillingPortal();
      window.location.href = portal_url;
    } catch (error) {
      const message =
        error instanceof ApiError && error.offline
          ? 'El portal de Stripe no está disponible sin conexión al gateway.'
          : 'No se pudo abrir el portal de gestión.';
      toast({ title: 'No se pudo abrir el portal', description: message, variant: 'danger' });
    } finally {
      setPortalLoading(false);
    }
  }

  async function handleScholarshipSubmit() {
    const parsed = scholarshipApplyInputSchema.safeParse({ reason });
    if (!parsed.success) {
      setReasonError(parsed.error.issues[0]?.message ?? 'Revisa el motivo indicado');
      return;
    }
    setReasonError(null);
    setApplying(true);
    try {
      await applyForScholarship(parsed.data);
      toast({ title: 'Solicitud enviada', description: 'Revisaremos tu caso pronto.', variant: 'success' });
      setScholarshipOpen(false);
      setReason('');
    } catch {
      toast({ title: 'No se pudo enviar la solicitud', variant: 'danger' });
    } finally {
      setApplying(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between">
        <div>
          <CardTitle>Tu suscripción</CardTitle>
          <CardDescription>
            Plan {tier.name} · {tier.price_monthly.toFixed(2)} €/mes
          </CardDescription>
        </div>
        <Badge variant={STATUS_VARIANT[subscription.status]}>{STATUS_LABEL[subscription.status]}</Badge>
      </div>

      {subscription.current_period_end ? (
        <p className="text-sm text-text-muted">
          {subscription.cancel_at_period_end ? 'Se cancela el ' : 'Se renueva el '}
          {new Intl.DateTimeFormat('es-ES', { dateStyle: 'long' }).format(
            new Date(subscription.current_period_end),
          )}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row">
        {tier.code !== 'free' ? (
          <Button type="button" variant="secondary" onClick={handlePortal} disabled={portalLoading}>
            <CreditCard className="size-4" aria-hidden />
            {portalLoading ? 'Abriendo…' : 'Gestionar suscripción'}
          </Button>
        ) : null}
        <Button type="button" variant="ghost" onClick={() => setScholarshipOpen(true)}>
          <GraduationCap className="size-4" aria-hidden />
          Solicitar beca
        </Button>
        <Link
          href="/billing/history"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-button px-5 text-base font-medium text-text-muted transition-colors hover:bg-surface-elevated hover:text-text"
        >
          Ver historial de pagos
        </Link>
      </div>

      <Modal
        open={scholarshipOpen}
        onClose={() => setScholarshipOpen(false)}
        title="Solicitar beca"
        description="Cuéntanos tu situación; validamos las solicitudes manualmente (RF-77)."
      >
        <div className="flex flex-col gap-4">
          <Textarea
            label="Motivo de la solicitud"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            error={reasonError ?? undefined}
            rows={5}
          />
          <Button type="button" onClick={handleScholarshipSubmit} disabled={applying}>
            {applying ? 'Enviando…' : 'Enviar solicitud'}
          </Button>
        </div>
      </Modal>
    </Card>
  );
}
