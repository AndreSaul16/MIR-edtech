import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password, display_name } = body;

    if (!email || !password || !display_name) {
      return NextResponse.json(
        { error: 'El nombre, el email y la contraseña son obligatorios' },
        { status: 400 },
      );
    }

    // Llamar al microservicio de autenticación a través del Gateway.
    const gatewayUrl = process.env.GATEWAY_URL || 'http://gateway:8000';

    const response = await fetch(`${gatewayUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, display_name }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { error: errorData.detail || 'No se pudo completar el registro' },
        { status: response.status },
      );
    }

    const data = await response.json();
    const { access_token, expires_in } = data;

    const res = NextResponse.json({ success: true });

    // Si el backend devuelve token en el registro, iniciamos sesión directamente.
    if (access_token) {
      res.cookies.set('token', access_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: expires_in ?? 3600,
        path: '/',
      });
    }

    return res;
  } catch (error) {
    console.error('Error en BFF Register:', error);
    return NextResponse.json(
      { error: 'Error interno del servidor en el BFF' },
      { status: 500 },
    );
  }
}
