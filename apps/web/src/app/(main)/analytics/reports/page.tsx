import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';
import { WeeklyReport } from '@/components/analytics/WeeklyReport';

export const metadata: Metadata = { title: 'Reporte semanal' };

// Server Component: shell + metadata. WeeklyReport se autofetchea en cliente
// con fallback demo determinista (analytics-svc: GET /analytics/weekly-report).
export default function WeeklyReportPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 pb-8">
      <div className="flex items-center gap-3">
        <Link
          href="/analytics"
          aria-label="Volver a analíticas"
          className="rounded-button p-2 text-text-muted transition-colors hover:bg-surface-elevated hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <div>
          <h1 className="flex items-center gap-2 font-display text-xl font-bold text-text">
            <FileText className="size-5 text-primary" aria-hidden />
            Reporte semanal
          </h1>
          <p className="text-sm text-text-muted">
            Un resumen automático de tu semana, comparado solo con tu propio historial.
          </p>
        </div>
      </div>

      <WeeklyReport />
    </div>
  );
}
