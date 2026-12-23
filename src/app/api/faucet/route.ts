import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
const COOLDOWN = 12 * 60 * 60 * 1000;
export async function POST(request: Request) {
  try {
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
    if (request.headers.get('x-playzone-user') !== user.id) return NextResponse.json({ error: 'La cuenta cambió. Recarga antes de continuar.' }, { status: 409 });
    const updated = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
      const account = await tx.user.findUniqueOrThrow({ where: { id: user.id } });
      const last = await tx.transaction.findFirst({ where: { userId: user.id, type: 'BONUS', description: 'Faucet de fichas gratis' }, orderBy: { createdAt: 'desc' } });
      if (last && Number(account.balance) >= 100 && Date.now() - last.createdAt.getTime() < COOLDOWN) return null;
      const result = await tx.user.update({ where: { id: user.id }, data: { balance: { increment: 500 }, version: { increment: 1 } } });
      await tx.transaction.create({ data: { userId: user.id, type: 'BONUS', amount: 500, description: 'Faucet de fichas gratis' } });
      return result;
    });
    if (!updated) return NextResponse.json({ error: 'Puedes reclamar cada 12 horas o cuando tengas menos de 100 fichas.' }, { status: 429 });
    return NextResponse.json({ ok: true, amount: 500, balance: Number(updated.balance), nextClaimAt: new Date(Date.now() + COOLDOWN).toISOString() });
  } catch { return NextResponse.json({ error: 'Servicio temporalmente no disponible.' }, { status: 503 }); }
}
