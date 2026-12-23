'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Receipt } from 'lucide-react';
import { getBillingHistory } from '@/lib/api/billing';
import type { Payment } from '@/lib/schemas/billing';
import { InvoiceRow } from '@/components/billing/InvoiceRow';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Button } from '@/components/ui/Button';

// Client Component: paginación por cursor ("cargar más"), no encaja con Pagination numérica.
export default function BillingHistoryPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);

  async function load(nextCursor?: string) {
    try {
      const result = await getBillingHistory(nextCursor);
      setPayments((prev) => (nextCursor ? [...prev, ...result.data] : result.data));
      setCursor(result.next_cursor);
      setError(null);
    } catch {
      setError('No se pudo cargar el historial de pagos.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setInitialized(true);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href="/billing" className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text">
          <ArrowLeft className="size-4" aria-hidden />
          Volver a suscripción
        </Link>
        <h1 className="font-display text-2xl font-bold text-text">Historial de pagos</h1>
      </div>

      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : error && payments.length === 0 ? (
        <ErrorState description={error} onRetry={() => { setLoading(true); void load(); }} />
      ) : initialized && payments.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="Sin pagos todavía"
          description="Aquí verás tus facturas en cuanto tengas una suscripción de pago."
        />
      ) : (
        <div className="flex flex-col gap-2">
          {payments.map((payment) => (
            <InvoiceRow key={payment.id} payment={payment} />
          ))}
          {cursor ? (
            <Button
              type="button"
              variant="secondary"
              className="mt-2 self-center"
              disabled={loadingMore}
              onClick={() => {
                setLoadingMore(true);
                void load(cursor);
              }}
            >
              {loadingMore ? 'Cargando…' : 'Cargar más'}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}
