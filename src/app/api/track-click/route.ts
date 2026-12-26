import { NextResponse } from 'next/server';
import { GameType } from '@prisma/client';
import { currentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { affiliatePublicationIssue } from '@/lib/affiliate-types';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const offerId = String(body?.offerId ?? '').slice(0, 100);
  const source = String(body?.source ?? 'unknown').slice(0, 80);
  const gameName = String(body?.game ?? '').toUpperCase();
  const game = Object.values(GameType).find(value => value === gameName);
  try {
    const offer = await prisma.affiliateOffer.findUnique({ where: { id: offerId } });
    if (!offer?.isActive || affiliatePublicationIssue(offer) !== null) return NextResponse.json({ error: 'Oferta no disponible.' }, { status: 400 });
    const user = await currentUser();
    await prisma.affiliateClick.create({ data: { offerId, source, userId: user?.id, game } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Registro de clics temporalmente no disponible.' }, { status: 503 });
  }
}
