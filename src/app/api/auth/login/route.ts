import { NextResponse } from 'next/server';
import { createSession, publicUser, verifyPassword } from '@/lib/auth';
import { readAuthInput } from '@/lib/auth-input';
import { checkLoginAccount } from '@/lib/account-rate-limit.mjs';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  const input = await readAuthInput(request, false);
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: input.status });
  const { email, password } = input.value;
  const limit = checkLoginAccount(email);
  if (!limit.allowed) return NextResponse.json({ error: 'Demasiados intentos. Inténtalo más tarde.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfter), 'Cache-Control': 'no-store' } });
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    // Perform scrypt even for unknown accounts to reduce timing-based enumeration.
    const dummyHash = `${'0'.repeat(32)}:${'0'.repeat(128)}`;
    const valid = await verifyPassword(password, user?.passwordHash || dummyHash);
    if (!user || !user.passwordHash || !valid) return NextResponse.json({ error: 'Correo o contraseña incorrectos.' }, { status: 401 });
    await createSession(user.id);
    return NextResponse.json({ ok: true, user: publicUser(user) });
  } catch { return NextResponse.json({ error: 'Servicio temporalmente no disponible.' }, { status: 503 }); }
}
