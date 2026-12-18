import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_SANDBOX_MODE !== 'true') return NextResponse.json({ error: 'Sandbox desactivado: depósitos reales no implementados.' }, { status: 403 });
  const body = await request.json(); const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount < 1 || amount > 50000) return NextResponse.json({ error: 'Monto inválido (1–50000 créditos).' }, { status: 400 });
  // Webhook simulado: acredita solo créditos de prueba. Sin pasarela ni dinero real.
  return NextResponse.json({ ok: true, mode: 'SANDBOX', amount, creditedAt: new Date().toISOString(), receipt: `TEST-${crypto.randomUUID()}` });
}
