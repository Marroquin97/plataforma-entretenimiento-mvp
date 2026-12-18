import { NextResponse } from 'next/server';
import { createRound, crashMultiplier } from '@/lib/fair';
export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_SANDBOX_MODE !== 'true') return NextResponse.json({ error: 'Solo disponible en sandbox.' }, { status: 403 });
  const body = await request.json(); const round = createRound();
  const outcome = body.game === 'crash' ? crashMultiplier(round.value) : Math.floor(round.value * 25);
  return NextResponse.json({ mode: 'SANDBOX', outcome, proof: { hash: round.hash, serverSeed: round.serverSeed, clientSeed: round.clientSeed, nonce: round.nonce }, message: 'Recalcula SHA-256(serverSeed:clientSeed:nonce) para verificar la ronda.' });
}
