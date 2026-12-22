import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { affiliates } from '@/config/affiliates';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const offerId = String(body.offerId ?? '');
  if (!affiliates.some(offer => offer.id === offerId)) return NextResponse.json({ error: 'Oferta inválida.' }, { status: 400 });
  const source = String(body.source ?? 'unknown').slice(0, 80);
  const game = String(body.game ?? '').toUpperCase();
  try {
  const user = await currentUser();
  await prisma.affiliateClick.create({ data: { offerId, source, userId: user?.id, game: ['CRASH','MINES','PLINKO','DICE','LIMBO','FORTUNE'].includes(game) ? game as any : undefined } });
  return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ error: 'Registro de clics temporalmente no disponible.' }, { status: 503 }); }
}
