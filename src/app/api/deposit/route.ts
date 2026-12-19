import { NextResponse } from 'next/server';
import { demoUser, prisma } from '@/lib/prisma';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_SANDBOX_MODE !== 'true') return NextResponse.json({ error: 'Sandbox desactivado: depósitos reales no implementados.' }, { status: 403 });
  const body = await request.json(); const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount < 1 || amount > 50000) return NextResponse.json({ error: 'Monto inválido (1–50000 créditos).' }, { status: 400 });
  // Webhook simulado: acredita solo créditos de prueba. Sin pasarela ni dinero real.
  const user = await demoUser();
  const receipt = await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { balance: { increment: amount }, totalDeposited: { increment: amount } } });
    return tx.transaction.create({ data: { userId: user.id, type: 'DEPOSIT', amount, description: `Depósito ${body.method === 'OXXO' ? 'OXXO' : 'SPEI'} de prueba` } });
  });
  return NextResponse.json({ ok: true, mode: 'SANDBOX', amount, creditedAt: receipt.createdAt, receipt: `TEST-${receipt.id}` });
}
