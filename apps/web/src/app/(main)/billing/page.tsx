import type { Metadata } from 'next';
import { serverFetch } from '@/lib/api/server';
import { subscriptionResponseSchema, type SubscriptionResponse } from '@/lib/schemas/billing';
import { AVAILABLE_TIERS } from '@/lib/api/billing';
import { SubscriptionStatus } from '@/components/billing/SubscriptionStatus';
import { PlanCard } from '@/components/billing/PlanCard';

export const metadata: Metadata = { title: 'Suscripción' };

// Server Component: hidrata el estado de la suscripción y delega checkout/portal a piezas cliente.
export default async function BillingPage() {
  const data: SubscriptionResponse | null = await serverFetch(
    'billing/subscription',
    subscriptionResponseSchema,
  );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold text-text">Suscripción</h1>
        <p className="text-text-muted">Gestiona tu plan y método de pago.</p>
      </div>

      {data ? (
        <SubscriptionStatus subscription={data.subscription} tier={data.tier} />
      ) : (
        <p className="text-sm text-text-muted">
          No se pudo cargar tu suscripción actual desde el servidor. Puedes explorar los planes
          disponibles a continuación.
        </p>
      )}

      <div className="flex flex-col gap-1">
        <h2 className="font-display text-lg font-semibold text-text">Planes disponibles</h2>
        <p className="text-sm text-text-muted">Cambia de plan cuando quieras, sin permanencia.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {AVAILABLE_TIERS.map((tier) => (
          <PlanCard key={tier.code} tier={tier} isCurrent={data?.tier.code === tier.code} />
        ))}
      </div>
    </div>
  );
}
