'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Alert } from '@/components/ui/Alert';
import { requestPasswordReset, resetPassword } from '@/lib/api/authExtra';
import { ApiError } from '@/lib/api/client';

const emailSchema = z.email({ error: 'Introduce un email válido' });
const passwordSchema = z
  .object({
    password: z.string().min(10, { error: 'La contraseña debe tener al menos 10 caracteres' }),
    confirm: z.string().min(10, { error: 'Confirma la contraseña' }),
  })
  .refine((data) => data.password === data.confirm, {
    error: 'Las contraseñas no coinciden',
    path: ['confirm'],
  });

/** Flujo de reset password (RF-95): sin `token` en la URL pide el email; con `token`, la nueva contraseña. */
function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleRequestSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Email inválido');
      return;
    }
    setFieldError(null);
    setServerError(null);
    setLoading(true);
    try {
      await requestPasswordReset(parsed.data);
      setDone(true);
    } catch (error) {
      setServerError(
        error instanceof ApiError && error.offline
          ? 'No hay conexión con el servidor. Inténtalo más tarde.'
          : 'No se pudo procesar la solicitud.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleResetSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const parsed = passwordSchema.safeParse({ password, confirm });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Revisa la contraseña');
      return;
    }
    setFieldError(null);
    setServerError(null);
    setLoading(true);
    try {
      await resetPassword(token, parsed.data.password);
      setDone(true);
      setTimeout(() => router.push('/login'), 2000);
    } catch (error) {
      setServerError(
        error instanceof ApiError && error.status === 401
          ? 'El enlace ha expirado o no es válido. Solicita uno nuevo.'
          : 'No se pudo restablecer la contraseña.',
      );
    } finally {
      setLoading(false);
    }
  }

  if (token) {
    return (
      <Card>
        <h2 className="mb-1 font-display text-xl font-semibold text-text">Nueva contraseña</h2>
        <p className="mb-6 text-sm text-text-muted">Elige una contraseña de al menos 10 caracteres.</p>

        {done ? (
          <Alert variant="success" title="Contraseña actualizada">
            Redirigiendo a iniciar sesión…
          </Alert>
        ) : (
          <form onSubmit={handleResetSubmit} className="flex flex-col gap-4" noValidate>
            <Input
              label="Nueva contraseña"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <Input
              label="Confirmar contraseña"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              error={fieldError ?? undefined}
              required
            />
            {serverError ? (
              <p role="alert" className="text-sm text-danger">
                {serverError}
              </p>
            ) : null}
            <Button type="submit" disabled={loading} className="mt-2 w-full">
              {loading ? 'Guardando…' : 'Restablecer contraseña'}
            </Button>
          </form>
        )}
      </Card>
    );
  }

  return (
    <Card>
      <h2 className="mb-1 font-display text-xl font-semibold text-text">Recuperar contraseña</h2>
      <p className="mb-6 text-sm text-text-muted">
        Te enviaremos un enlace para restablecerla (caduca en 1 hora).
      </p>

      {done ? (
        <Alert variant="success" title="Revisa tu correo">
          Si ese email existe en nuestro sistema, recibirás un enlace para restablecer tu
          contraseña.
        </Alert>
      ) : (
        <form onSubmit={handleRequestSubmit} className="flex flex-col gap-4" noValidate>
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="tu@correo.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={fieldError ?? undefined}
            required
          />
          {serverError ? (
            <p role="alert" className="text-sm text-danger">
              {serverError}
            </p>
          ) : null}
          <Button type="submit" disabled={loading} className="mt-2 w-full">
            {loading ? 'Enviando…' : 'Enviar enlace'}
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-text-muted">
        <Link href="/login" className="text-accent hover:underline">
          Volver a iniciar sesión
        </Link>
      </p>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
