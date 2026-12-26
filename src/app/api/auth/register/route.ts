import { NextResponse } from 'next/server';
import { createSession, hashPassword, publicUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { readAuthInput } from '@/lib/auth-input';

export async function POST(request: Request) {
  const input = await readAuthInput(request, true);
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: input.status });
  const { email, password, displayName } = input.value;
  try {
    const user = await prisma.user.create({ data: { email, displayName, passwordHash: await hashPassword(password), balance: 1000, transactions: { create: { type: 'BONUS', amount: 1000, description: 'Bono de bienvenida' } } } });
    await createSession(user.id);
    return NextResponse.json({ ok: true, user: publicUser(user) }, { status: 201 });
  } catch (error: any) {
    if (error?.code === 'P2002') return NextResponse.json({ error: 'Ese correo ya está registrado.' }, { status: 409 });
    console.error('register failed'); return NextResponse.json({ error: 'No se pudo crear la cuenta.' }, { status: 503 });
  }
}
