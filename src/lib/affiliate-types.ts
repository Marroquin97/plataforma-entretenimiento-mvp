export type ManagedAffiliateOffer = {
  id: string;
  slot: number;
  title: string;
  badge: string;
  description: string;
  promoCode: string;
  url: string;
  ctaText: string;
  legalNote: string;
  isActive: boolean;
  updatedAt: string;
};

export type PublicAffiliateOffer = Omit<ManagedAffiliateOffer, 'updatedAt' | 'isActive'>;
export type AffiliateFields = Omit<PublicAffiliateOffer, 'id' | 'slot'>;

export const affiliateDisclosure = 'Publicidad de afiliados · +18. PlayZone puede recibir una comisión. El sitio externo es independiente; consulta sus condiciones.';

export function affiliateHostname(value: string): string | null {
  // A syntax check only, not a network request or proof of partner authorization.
  if (value.length > 2048 || /[\s\\\x00-\x1f\x7f]/.test(value) || /PEGAR_AQUI_|tu-enlace-afiliado-/i.test(value) || !/^https:\/\//i.test(value)) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) || /^\d+(?:\.\d+){3}$/.test(host) ||
      /\.(localhost|local|internal|invalid|test|example)$/.test(host)) return null;
    return host;
  } catch { return null; }
}

export function validAffiliateUrl(value: string): boolean {
  return affiliateHostname(value) !== null;
}

export function prepareAffiliateLink(name: string, value: string): AffiliateFields | null {
  const title = name.trim();
  const url = value.trim();
  if (!title || title.length > 160 || !validAffiliateUrl(url)) return null;
  return {
    title, url, badge: 'Socio afiliado', description: 'Consulta el sitio del socio y sus condiciones.',
    promoCode: '', ctaText: 'Visitar sitio del socio',
    legalNote: '+18. Aplican los términos y condiciones del sitio externo. Las fichas virtuales de PlayZone no tienen valor monetario.',
  };
}

export function affiliatePublicationIssue(offer: AffiliateFields): string | null {
  if (!validAffiliateUrl(offer.url)) return 'Indica el enlace HTTPS oficial de seguimiento, sin credenciales.';
  if (!offer.title.trim() || !offer.description.trim() || !offer.ctaText.trim() || !offer.legalNote.trim()) return 'Completa nombre, descripción, botón y condiciones.';
  if (/pendiente de aprobación|pendiente de autorizaci[oó]n|por confirmar|sin configurar/i.test([offer.title, offer.badge, offer.description, offer.legalNote].join(' ')) ||
      /^PLAYZONE(?:1000|80|100)$/i.test(offer.promoCode.trim())) return 'Sustituye los ejemplos pendientes por información autorizada del socio.';
  return null;
}
