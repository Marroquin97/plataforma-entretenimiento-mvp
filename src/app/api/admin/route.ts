import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { adminAccessError } from '@/lib/admin-auth';
import { seedAffiliateOffers } from '@/lib/affiliate-store';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const denied = adminAccessError(request);
  if (denied) return denied;
  try {
    await seedAffiliateOffers();
    const [users, affiliateClicks, offers] = await Promise.all([
      prisma.user.count(),
      prisma.affiliateClick.groupBy({ by: ['offerId', 'source', 'game'], _count: { _all: true }, orderBy: { _count: { offerId: 'desc' } } }),
      prisma.affiliateOffer.findMany({ orderBy: { slot: 'asc' } }),
    ]);
    return NextResponse.json({ ok: true, mode: 'FREE_TO_PLAY', users, affiliateClicks, offers }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Base de datos no disponible o esquema pendiente de aplicar.' }, { status: 503 });
  }
}
export async function PATCH() {
  return NextResponse.json({ error: 'Los retiros monetarios están deshabilitados.' }, { status: 410 });
}
