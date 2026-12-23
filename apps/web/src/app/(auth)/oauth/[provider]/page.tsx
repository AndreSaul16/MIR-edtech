'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { exchangeOAuthCode } from '@/lib/api/authExtra';
import { ApiError } from '@/lib/api/client';

const SUPPORTED_PROVIDERS = new Set(['google', 'apple']);

/**
 * Callback de social login (RF-93). Intercambia el `code`/`id_token` del proveedor por tokens
 * a través del gateway. Nota de arquitectura: el establecimiento de la cookie httpOnly de
 * sesión lo hace hoy únicamente `/api/auth/login` (fuera de esta whitelist de dominio); esta
 * página deja al usuario en un estado claro de éxito/error y lo redirige a login para completar
 * el acceso hasta que exista una ruta BFF equivalente para OAuth.
 */
function OAuthCallback() {
  const params = useParams<{ provider: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();

  const provider = params.provider;
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!SUPPORTED_PROVIDERS.has(provider)) {
      setStatus('error');
      setMessage('Proveedor de login no soportado.');
      return;
    }

    const code = searchParams.get('code');
    const idToken = searchParams.get('id_token');
    const authorizationCode = searchParams.get('authorization_code');

    if (!code && !idToken) {
      setStatus('error');
      setMessage('Falta el código de autorización del proveedor.');
      return;
    }

    const payload: Record<string, string> = {};
    if (idToken) payload.id_token = idToken;
    if (code) payload.code = code;
    if (authorizationCode) payload.authorization_code = authorizationCode;

    exchangeOAuthCode(provider, payload)
      .then(() => {
        setStatus('success');
        setTimeout(() => router.push('/login'), 1500);
      })
      .catch((error: unknown) => {
        setStatus('error');
        setMessage(
          error instanceof ApiError && error.offline
            ? 'No hay conexión con el servidor de autenticación.'
            : 'No se pudo completar el login con ' + provider + '.',
        );
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider]);

  return (
    <Card className="flex flex-col items-center gap-4 text-center">
      {status === 'loading' ? (
        <>
          <Spinner size="lg" />
          <p className="text-sm text-text-muted">Completando inicio de sesión…</p>
        </>
      ) : null}

      {status === 'success' ? (
        <Alert variant="success" title="¡Listo!">
          Redirigiendo…
        </Alert>
      ) : null}

      {status === 'error' ? (
        <>
          <Alert variant="danger" title="No se pudo iniciar sesión">
            {message}
          </Alert>
          <Button type="button" variant="secondary" onClick={() => router.push('/login')}>
            Volver a iniciar sesión
          </Button>
        </>
      ) : null}

      <p className="text-xs text-text-muted">
        <Link href="/login" className="text-accent hover:underline">
          Ir a login
        </Link>
      </p>
    </Card>
  );
}

export default function OAuthCallbackPage() {
  return (
    <Suspense fallback={null}>
      <OAuthCallback />
    </Suspense>
  );
}
