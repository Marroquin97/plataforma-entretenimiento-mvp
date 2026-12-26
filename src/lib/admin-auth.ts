import { NextResponse } from 'next/server';
import { matchesSecret } from './token-auth';
import { configuredSecret } from './runtime-secrets.mjs';

export function adminAccessError(request: Request) {
  const token = configuredSecret('ADMIN_TOKEN');
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!token) return NextResponse.json({ error: 'Servicio temporalmente no disponible.' }, { status: 503, headers });
  if (!matchesSecret(request.headers.get('authorization'), `Bearer ${token}`)) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401, headers });
  }
  return null;
}
