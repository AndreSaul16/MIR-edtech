import { CloudOff } from 'lucide-react';
import Link from 'next/link';

export const metadata = { title: 'Sin conexión' };

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg px-4 text-center">
      <CloudOff className="size-16 text-warning" aria-hidden />
      <h1 className="font-display text-2xl font-bold text-text">Estás sin conexión</h1>
      <p className="max-w-sm text-text-muted">
        Tus repasos se guardan localmente y se sincronizarán automáticamente cuando vuelvas a
        tener conexión.
      </p>
      <Link
        href="/today"
        className="rounded-button bg-primary px-6 py-3 font-medium text-primary-foreground hover:bg-primary-dark"
      >
        Reintentar
      </Link>
    </main>
  );
}
