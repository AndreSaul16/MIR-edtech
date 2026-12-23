import { FileText, ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import type { Payment } from '@/lib/schemas/billing';

const STATUS_VARIANT: Record<Payment['status'], 'success' | 'warning' | 'danger' | 'default'> = {
  succeeded: 'success',
  pending: 'warning',
  failed: 'danger',
  refunded: 'default',
};

const STATUS_LABEL: Record<Payment['status'], string> = {
  succeeded: 'Pagado',
  pending: 'Pendiente',
  failed: 'Fallido',
  refunded: 'Reembolsado',
};

export interface InvoiceRowProps {
  payment: Payment;
}

/** Fila de una factura del historial de pagos (RF-75). */
export function InvoiceRow({ payment }: InvoiceRowProps) {
  const formattedDate = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' }).format(
    new Date(payment.created_at),
  );
  const formattedAmount = new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: payment.currency,
  }).format(payment.amount);

  return (
    <div className="flex items-center justify-between gap-4 rounded-button border border-border bg-surface-elevated px-4 py-3">
      <div className="flex items-center gap-3">
        <span className="flex size-9 items-center justify-center rounded-full bg-surface text-text-muted">
          <FileText className="size-4" aria-hidden />
        </span>
        <div className="flex flex-col">
          <span className="text-sm font-medium text-text">{formattedAmount}</span>
          <span className="text-xs text-text-muted">{formattedDate}</span>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Badge variant={STATUS_VARIANT[payment.status]}>{STATUS_LABEL[payment.status]}</Badge>
        {payment.invoice_url ? (
          <a
            href={payment.invoice_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm text-accent hover:underline"
            aria-label="Ver factura"
          >
            <ExternalLink className="size-4" aria-hidden />
          </a>
        ) : null}
      </div>
    </div>
  );
}
