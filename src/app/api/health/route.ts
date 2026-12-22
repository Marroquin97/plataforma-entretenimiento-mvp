import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ status: 'unavailable', database: 'not_configured' }, { status: 503, headers });
  }
  try {
    await prisma.$transaction(async tx => {
      await tx.$executeRaw`SET LOCAL statement_timeout = '2000ms'`;
      await tx.$queryRaw`SELECT 1`;
    }, { maxWait: 1000, timeout: 3000 });
    return NextResponse.json({ status: 'ok', database: 'connected' }, { headers });
  } catch {
    return NextResponse.json({ status: 'unavailable', database: 'unreachable' }, { status: 503, headers });
  }
}
