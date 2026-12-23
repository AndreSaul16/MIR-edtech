'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import { Card, CardTitle, CardDescription } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/useToast';
import { subscribe } from '@/lib/api/billing';
import { ApiError } from '@/lib/api/client';
import type { Tier } from '@/lib/schemas/billing';
import { cn } from '@/lib/utils/cn';

export interface PlanCardProps {
  tier: Tier;
  isCurrent: boolean;
}

function formatFeature(key: string, value: boolean | number | string): string | null {
  if (key === 'daily_review_cap') return value === -1 ? 'Repasos ilimitados' : `${value} repasos/día`;
  if (key === 'simulacros_per_week') return value === -1 ? 'Simulacros ilimitados' : `${value} simulacro/semana`;
  if (key === 'analytics') return value ? 'Analíticas avanzadas' : null;
  if (key === 'export') return value ? 'Exportación CSV/PDF' : null;
  if (key === 'mentorship') return value ? 'Mentoría médico→opositor' : null;
  if (key === 'exclusive_content') return value ? 'Contenido exclusivo' : null;
  return null;
}

/** Tarjeta de plan de suscripción con selector de ciclo y CTA de checkout (RF-74/75). */
export function PlanCard({ tier, isCurrent }: PlanCardProps) {
  const { toast } = useToast();
  const [cycle, setCycle] = useState<'monthly' | 'annually'>('monthly');
  const [loading, setLoading] = useState(false);

  const price = cycle === 'monthly' ? tier.price_monthly : tier.price_annually;
  const isFree = tier.code === 'free';
  const features = Object.entries(tier.features)
    .map(([key, value]) => formatFeature(key, value))
    .filter((label): label is string => label !== null);

  async function handleSubscribe() {
    if (isFree || tier.code === 'free') return;
    setLoading(true);
    try {
      const { checkout_url } = await subscribe({
        tier_code: tier.code as 'premium' | 'pro',
        billing_cycle: cycle,
      });
      window.location.href = checkout_url;
    } catch (error) {
      const message =
        error instanceof ApiError && error.offline
          ? 'El checkout de Stripe no está disponible sin conexión al gateway.'
          : 'No se pudo iniciar la suscripción. Inténtalo de nuevo.';
      toast({ title: 'No se pudo suscribir', description: message, variant: 'danger' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className={cn('flex flex-col gap-4', isCurrent && 'border-primary')}>
      <div className="flex items-start justify-between">
        <div>
          <CardTitle>{tier.name}</CardTitle>
          <CardDescription>
            {isFree ? 'Gratis para siempre' : `${price.toFixed(2)} € / ${cycle === 'monthly' ? 'mes' : 'año'}`}
          </CardDescription>
        </div>
        {isCurrent ? <Badge variant="primary">Tu plan</Badge> : null}
      </div>

      {!isFree ? (
        <SegmentedControl
          ariaLabel="Ciclo de facturación"
          options={[
            { value: 'monthly', label: 'Mensual' },
            { value: 'annually', label: 'Anual' },
          ]}
          value={cycle}
          onChange={(value) => setCycle(value as 'monthly' | 'annually')}
        />
      ) : null}

      <ul className="flex flex-col gap-2">
        {features.map((feature) => (
          <li key={feature} className="flex items-center gap-2 text-sm text-text">
            <Check className="size-4 shrink-0 text-accent" aria-hidden />
            {feature}
          </li>
        ))}
      </ul>

      {!isFree ? (
        <Button type="button" onClick={handleSubscribe} disabled={loading || isCurrent} className="mt-auto">
          {isCurrent ? 'Plan actual' : loading ? 'Redirigiendo…' : `Suscribirme a ${tier.name}`}
        </Button>
      ) : null}
    </Card>
  );
}
