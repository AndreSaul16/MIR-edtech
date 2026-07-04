'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { registerSchema } from '@/lib/schemas/auth';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';

type FieldErrors = Partial<
  Record<'display_name' | 'email' | 'password' | 'confirm_password', string>
>;

export default function RegisterPage() {
  const router = useRouter();
  const register = useAuthStore((s) => s.register);
  const loading = useAuthStore((s) => s.loading);
  const serverError = useAuthStore((s) => s.error);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});

    const formData = new FormData(event.currentTarget);
    const parsed = registerSchema.safeParse({
      display_name: formData.get('display_name'),
      email: formData.get('email'),
      password: formData.get('password'),
      confirm_password: formData.get('confirm_password'),
    });

    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (
          field === 'display_name' ||
          field === 'email' ||
          field === 'password' ||
          field === 'confirm_password'
        ) {
          errors[field] = issue.message;
        }
      }
      setFieldErrors(errors);
      return;
    }

    const ok = await register({
      display_name: parsed.data.display_name,
      email: parsed.data.email,
      password: parsed.data.password,
    });
    if (ok) router.push('/today');
  }

  return (
    <Card>
      <h2 className="mb-1 font-display text-xl font-semibold text-text">Crear cuenta</h2>
      <p className="mb-6 text-sm text-text-muted">Empieza tu preparación hoy.</p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <Input
          label="Nombre"
          name="display_name"
          type="text"
          autoComplete="name"
          placeholder="Nombre y apellidos"
          error={fieldErrors.display_name}
          required
        />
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
          autoComplete="new-password"
          placeholder="Mínimo 8 caracteres"
          error={fieldErrors.password}
          required
        />
        <Input
          label="Confirmar contraseña"
          name="confirm_password"
          type="password"
          autoComplete="new-password"
          placeholder="Repite la contraseña"
          error={fieldErrors.confirm_password}
          required
        />

        {serverError ? (
          <p role="alert" className="text-sm text-danger">
            {serverError}
          </p>
        ) : null}

        <Button type="submit" disabled={loading} className="mt-2 w-full">
          {loading ? 'Creando cuenta…' : 'Crear cuenta'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-text-muted">
        ¿Ya tienes cuenta?{' '}
        <Link href="/login" className="text-accent hover:underline">
          Inicia sesión
        </Link>
      </p>
    </Card>
  );
}
