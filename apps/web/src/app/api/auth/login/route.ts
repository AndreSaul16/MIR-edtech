import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { error: 'El email y la contraseña son obligatorios' },
        { status: 400 }
      );
    }

    // Llamar al microservicio de autenticación a través del Gateway
    // Usamos el nombre del servicio en Docker o localhost en desarrollo
    const gatewayUrl = process.env.GATEWAY_URL || 'http://gateway:8000';
    
    const response = await fetch(`${gatewayUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return NextResponse.json(
        { error: errorData.detail || 'Credenciales incorrectas' },
        { status: response.status }
      );
    }

    const data = await response.json();
    const { access_token, expires_in } = data;

    // Crear la respuesta y configurar la cookie HttpOnly segura
    const res = NextResponse.json({ success: true });
    
    res.cookies.set('token', access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: expires_in, // Tiempo de expiración del token en segundos
      path: '/',
    });

    return res;
  } catch (error) {
    console.error('Error en BFF Login:', error);
    return NextResponse.json(
      { error: 'Error interno del servidor en el BFF' },
      { status: 500 }
    );
  }
}
