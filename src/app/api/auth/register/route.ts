import { NextResponse } from 'next/server';
import { createSession, hashPassword, publicUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  const displayName = String(body.displayName ?? '').trim().slice(0, 80) || null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Correo inválido.' }, { status: 400 });
  if (password.length < 10) return NextResponse.json({ error: 'La contraseña debe tener al menos 10 caracteres.' }, { status: 400 });
  try {
    const user = await prisma.user.create({ data: { email, displayName, passwordHash: await hashPassword(password), balance: 1000, transactions: { create: { type: 'BONUS', amount: 1000, description: 'Bono de bienvenida' } } } });
    await createSession(user.id);
    return NextResponse.json({ ok: true, user: publicUser(user) }, { status: 201 });
  } catch (error: any) {
    if (error?.code === 'P2002') return NextResponse.json({ error: 'Ese correo ya está registrado.' }, { status: 409 });
    console.error('register', error); return NextResponse.json({ error: 'No se pudo crear la cuenta.' }, { status: 503 });
  }
}
