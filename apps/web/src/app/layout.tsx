import type { Metadata, Viewport } from 'next';
import '@/styles/globals.css';
import { ServiceWorkerRegistrar } from '@/components/pwa/ServiceWorkerRegistrar';

export const metadata: Metadata = {
  title: {
    default: 'MIR EdTech',
    template: '%s · MIR EdTech',
  },
  description:
    'Plataforma de estudio MIR: repaso espaciado FSRS, simulacros y estudio offline-first.',
  applicationName: 'MIR EdTech',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'MIR EdTech',
  },
};

export const viewport: Viewport = {
  themeColor: '#0a0a0f',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-dvh bg-bg text-text antialiased">
        {children}
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
