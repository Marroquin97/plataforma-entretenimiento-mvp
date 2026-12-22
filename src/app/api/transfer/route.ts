import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  const sender = await currentUser();
  if (!sender) return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const recipientKey = String(body.recipient ?? '').trim().toLowerCase();
  const amount = Number(body.amount);
  if (!recipientKey || !Number.isFinite(amount) || amount < 1 || amount > 50000) return NextResponse.json({ error: 'Destinatario o monto inválido.' }, { status: 400 });
  if (recipientKey === sender.email || recipientKey === sender.id) return NextResponse.json({ error: 'No puedes transferirte a ti mismo.' }, { status: 400 });
  try {
    const transfer = await prisma.$transaction(async tx => {
      const recipient = await tx.user.findFirst({ where: { OR: [{ email: recipientKey }, { id: recipientKey }] } });
      if (!recipient) throw new Error('RECIPIENT_NOT_FOUND');
      const debit = await tx.user.updateMany({ where: { id: sender.id, balance: { gte: amount } }, data: { balance: { decrement: amount }, version: { increment: 1 } } });
      if (debit.count !== 1) throw new Error('INSUFFICIENT_BALANCE');
      await tx.user.update({ where: { id: recipient.id }, data: { balance: { increment: amount }, version: { increment: 1 } } });
      const item = await tx.transfer.create({ data: { senderId: sender.id, recipientId: recipient.id, amount, note: String(body.note ?? '').slice(0, 160) || null } });
      await tx.transaction.create({ data: { userId: sender.id, type: 'WITHDRAWAL', amount, description: `Transferencia enviada a ${recipient.email}`, metadata: { transferId: item.id, direction: 'OUT' } } });
      await tx.transaction.create({ data: { userId: recipient.id, type: 'DEPOSIT', amount, description: `Transferencia recibida de ${sender.email}`, metadata: { transferId: item.id, direction: 'IN' } } });
      return item;
    });
    return NextResponse.json({ ok: true, transferId: transfer.id, amount, status: transfer.status });
  } catch (error) {
    if (error instanceof Error && error.message === 'RECIPIENT_NOT_FOUND') return NextResponse.json({ error: 'No existe ese usuario.' }, { status: 404 });
    if (error instanceof Error && error.message === 'INSUFFICIENT_BALANCE') return NextResponse.json({ error: 'Saldo insuficiente.' }, { status: 409 });
    console.error('transfer', error); return NextResponse.json({ error: 'No se pudo completar la transferencia.' }, { status: 500 });
  }
}
