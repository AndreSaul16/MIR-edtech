import { MainNav } from '@/components/layout/MainNav';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { OnlineIndicator } from '@/components/pwa/OnlineIndicator';
import { Toaster } from '@/components/ui/Toaster';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh bg-bg">
      <MainNav />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-bg/90 px-4 py-3 backdrop-blur md:px-8">
          <span className="font-display text-base font-semibold text-text md:hidden">
            MIR EdTech
          </span>
          <div className="ml-auto flex items-center gap-3">
            <OnlineIndicator />
            <NotificationBell />
          </div>
        </header>
        <main className="flex-1 px-4 pb-24 pt-6 md:px-8 md:pb-8">{children}</main>
      </div>
      <Toaster />
    </div>
  );
}
