export type AffiliateOffer = {
  id: string;
  name: string;
  title: string;
  description: string;
  badge: string;
  cta: string;
  bonus: string;
  code: string;
  url: string;
  legalNote: string;
};

// Valores iniciales: se copian desactivados a PostgreSQL solo si la tabla está vacía.
// Administra las ofertas publicadas desde /admin; editar este archivo no sobrescribe la base.
// Los espacios vacíos son borradores neutros, sin bonos ni códigos inventados.
export const affiliates: AffiliateOffer[] = [1, 2, 3].map(slot => ({
  id: `casino-mx-${slot}`, name: `Socio ${slot} · sin configurar`,
  title: `Socio ${slot} · sin configurar`, description: 'Pendiente de autorización del socio.',
  badge: '', cta: 'Visitar sitio del socio', bonus: '', code: '', url: '',
  legalNote: '+18. Pendiente de autorización del socio.',
}));

export function isAffiliateConfigured(offer: AffiliateOffer): boolean {
  if (offer.url.includes('PEGAR_AQUI_') || offer.url.includes('tu-enlace-afiliado-')) return false;
  try { return new URL(offer.url).protocol === 'https:'; } catch { return false; }
}

export const primaryAffiliate = affiliates[0];
