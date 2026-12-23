import type { Metadata } from 'next';
import { LineChart } from 'lucide-react';
import { Dashboard } from '@/components/analytics/Dashboard';
import { StreakCounter } from '@/components/gamification/StreakCounter';
import { XPBar } from '@/components/gamification/XPBar';
import { BadgeGrid } from '@/components/gamification/BadgeGrid';
import { EvolutionTimeline } from '@/components/gamification/EvolutionTimeline';
import { RecordCelebration } from '@/components/gamification/RecordCelebration';

export const metadata: Metadata = { title: 'Analíticas' };

// Server Component: shell + metadata. Los datos (dashboard, XP, racha, badges,
// evolución) se cargan en cliente con fallback demo determinista si el
// backend no responde (ver src/lib/api/analytics.ts y gamification.ts).
export default function AnalyticsPage() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 pb-8">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-text">
          <LineChart className="size-6 text-primary" aria-hidden />
          Tu evolución
        </h1>
        <p className="text-text-muted">
          Tu progreso, siempre comparado contigo mismo — nunca con otros opositores.
        </p>
      </div>

      <Dashboard />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StreakCounter />
        <XPBar />
      </div>

      <EvolutionTimeline />

      <BadgeGrid />

      <RecordCelebration />
    </div>
  );
}
