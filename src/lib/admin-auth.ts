import { NextResponse } from 'next/server';

export function adminAccessError(request: Request) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return NextResponse.json({ error: 'ADMIN_TOKEN no está configurado.' }, { status: 503 });
  if (request.headers.get('authorization') !== `Bearer ${token}`) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  }
  return null;
}
