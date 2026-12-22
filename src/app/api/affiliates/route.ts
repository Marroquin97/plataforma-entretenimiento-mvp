import { NextResponse } from 'next/server';
import { getActiveAffiliateOffers } from '@/lib/affiliate-store';
export const dynamic = 'force-dynamic';

export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    return NextResponse.json({ offers: await getActiveAffiliateOffers() }, { headers });
  } catch {
    return NextResponse.json({ offers: [], error: 'Ofertas temporalmente no disponibles.' }, { status: 503, headers });
  }
}
