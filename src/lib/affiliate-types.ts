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

export function validAffiliateUrl(value: string): boolean {
  if (/PEGAR_AQUI_|tu-enlace-afiliado-/i.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}
