'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { loginSchema } from '@/lib/schemas/auth';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const login = useAuthStore((s) => s.login);
  const loading = useAuthStore((s) => s.loading);
  const serverError = useAuthStore((s) => s.error);

  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});

    const formData = new FormData(event.currentTarget);
    const parsed = loginSchema.safeParse({
      email: formData.get('email'),
      password: formData.get('password'),
    });

    if (!parsed.success) {
      const errors: { email?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'email') errors.email = issue.message;
        if (field === 'password') errors.password = issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    const ok = await login(parsed.data.email, parsed.data.password);
    if (ok) {
      const callbackUrl = searchParams.get('callbackUrl') ?? '/today';
      router.push(callbackUrl);
    }
  }

  return (
    <Card>
      <h2 className="mb-1 font-display text-xl font-semibold text-text">Iniciar sesión</h2>
      <p className="mb-6 text-sm text-text-muted">Accede a tu plan de estudio.</p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <Input
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="tu@correo.com"
          error={fieldErrors.email}
          required
        />
        <Input
          label="Contraseña"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="********"
          error={fieldErrors.password}
          required
        />

        {serverError ? (
          <p role="alert" className="text-sm text-danger">
            {serverError}
          </p>
        ) : null}

        <Button type="submit" disabled={loading} className="mt-2 w-full">
          {loading ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-text-muted">
        ¿No tienes cuenta?{' '}
        <Link href="/register" className="text-accent hover:underline">
          Regístrate
        </Link>
      </p>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
