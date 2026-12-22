import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { currentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  if (process.env.SANDBOX_MODE !== 'true') return NextResponse.json({ error: 'Configura una pasarela de pagos antes de aceptar dinero real.' }, { status: 503 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
  const body = await request.json(); const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount < 1 || amount > 50000) return NextResponse.json({ error: 'Monto inválido (1–50000 créditos).' }, { status: 400 });
  const reference = String(body.reference ?? `sandbox-${randomUUID()}`).slice(0, 100);
  const bonus = body.bonus === true ? Math.round(amount * 0.05 * 100) / 100 : 0;
  const credited = amount + bonus;
  const receipt = await prisma.$transaction(async (tx) => {
    const existing = await tx.transaction.findUnique({ where: { reference } });
    if (existing) return existing;
    await tx.user.update({ where: { id: user.id }, data: { balance: { increment: credited }, totalDeposited: { increment: amount } } });
    return tx.transaction.create({ data: { userId: user.id, type: 'DEPOSIT', amount: credited, reference, metadata: { principal: amount, bonus, method: body.method === 'OXXO' ? 'OXXO' : 'SPEI' }, description: `Depósito acreditado (${body.method === 'OXXO' ? 'OXXO' : 'SPEI'} sandbox)` } });
  });
  return NextResponse.json({ ok: true, mode: 'SANDBOX', amount, credited: Number(receipt.amount), creditedAt: receipt.createdAt, receipt: `TEST-${receipt.id}` });
}
