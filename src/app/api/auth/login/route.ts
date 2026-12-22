import { NextResponse } from 'next/server';
import { createSession, publicUser, verifyPassword } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  try {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash || !(await verifyPassword(password, user.passwordHash))) return NextResponse.json({ error: 'Correo o contraseña incorrectos.' }, { status: 401 });
  await createSession(user.id);
  return NextResponse.json({ ok: true, user: publicUser(user) });
  } catch { return NextResponse.json({ error: 'Servicio temporalmente no disponible.' }, { status: 503 }); }
}
