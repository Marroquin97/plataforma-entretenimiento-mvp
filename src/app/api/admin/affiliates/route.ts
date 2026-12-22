import { NextResponse } from 'next/server';
import { adminAccessError } from '@/lib/admin-auth';
import { validAffiliateUrl } from '@/lib/affiliate-types';
import { prisma } from '@/lib/prisma';

const limits = { title: 160, badge: 40, description: 700, promoCode: 80, url: 2048, ctaText: 100, legalNote: 1000 } as const;
export async function PATCH(request: Request) {
  const denied = adminAccessError(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
  if (!body || typeof body !== 'object' || typeof body.id !== 'string' || body.id.length > 100 || typeof body.isActive !== 'boolean') return bad('Datos de oferta inválidos.');
  if (typeof body.updatedAt !== 'string' || !Number.isFinite(Date.parse(body.updatedAt))) return bad('Recarga el panel antes de guardar.');
  const data = {} as Record<keyof typeof limits, string>;
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    if (typeof body[key] !== 'string' || body[key].length > limits[key]) return bad(`Revisa ${key}: máximo ${limits[key]} caracteres.`);
    data[key] = body[key].trim();
  }
  if (!data.title || !data.ctaText || !data.description) return bad('Completa título, descripción y texto del botón.');
  if (body.isActive && (!validAffiliateUrl(data.url) || !data.legalNote)) return bad('Para activar, indica una URL HTTPS real y las condiciones de la oferta.');
  if (data.url && !validAffiliateUrl(data.url) && !/^PEGAR_AQUI_TU_LINK_AFILIADO_[1-3]$/.test(data.url)) return bad('Usa una URL HTTPS sin credenciales.');
  try {
    const offer = await prisma.$transaction(async tx => {
      const result = await tx.affiliateOffer.updateMany({
        where: { id: body.id, updatedAt: new Date(body.updatedAt) },
        data: { ...data, isActive: body.isActive },
      });
      if (result.count !== 1) return null;
      return tx.affiliateOffer.findUniqueOrThrow({ where: { id: body.id } });
    });
    if (!offer) return NextResponse.json({ error: 'La oferta cambió en otra sesión. Recarga el panel y vuelve a editarla.' }, { status: 409 });
    return NextResponse.json({ ok: true, offer }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'No se pudo guardar. Comprueba la conexión e inténtalo de nuevo.' }, { status: 503 });
  }
}
