import type { Metadata } from 'next';
import Link from 'next/link';
import { Award, CreditCard, TrendingUp } from 'lucide-react';
import { serverFetch } from '@/lib/api/server';
import { profileSchema, notificationPreferencesResponseSchema, type Profile } from '@/lib/schemas/account';
import type { NotificationPreferences } from '@/lib/schemas/account';
import { Avatar } from '@/components/ui/Avatar';
import { ProfileForm } from '@/components/profile/ProfileForm';
import { SettingsSection } from '@/components/profile/SettingsSection';

export const metadata: Metadata = { title: 'Mi perfil' };

// Server Component: hidrata perfil + preferencias, delega la edición a piezas cliente.
export default async function ProfilePage() {
  const profile: Profile | null = await serverFetch('me/profile', profileSchema);
  const notificationData = await serverFetch(
    'notifications/preferences',
    notificationPreferencesResponseSchema,
  );
  const preferences: NotificationPreferences | null = notificationData?.preferences ?? null;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex items-center gap-4">
        <Avatar name={profile?.display_name ?? 'Opositor'} size="lg" />
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl font-bold text-text">
            {profile?.display_name ?? 'Tu perfil'}
          </h1>
          <p className="text-text-muted">Perfil, ajustes y preferencias de tu cuenta.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/profile/badges"
          className="inline-flex h-11 items-center gap-2 rounded-button border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-elevated"
        >
          <Award className="size-4 text-accent" aria-hidden />
          Mis logros
        </Link>
        <Link
          href="/profile/personal-best"
          className="inline-flex h-11 items-center gap-2 rounded-button border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-elevated"
        >
          <TrendingUp className="size-4 text-accent" aria-hidden />
          Récord personal
        </Link>
        <Link
          href="/billing"
          className="inline-flex h-11 items-center gap-2 rounded-button border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-elevated"
        >
          <CreditCard className="size-4 text-accent" aria-hidden />
          Suscripción
        </Link>
      </div>

      {!profile ? (
        <p className="text-sm text-text-muted">
          No se pudo cargar tu perfil desde el servidor. Puedes seguir editando y se guardará al
          reconectar.
        </p>
      ) : null}

      <ProfileForm initialProfile={profile} />
      <SettingsSection initialPreferences={preferences} />
    </div>
  );
}
