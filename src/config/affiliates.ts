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
// Ejemplos pendientes de aprobación: los importes y códigos deben confirmarse con el socio.
export const affiliates: AffiliateOffer[] = [
  {
    id: 'casino-mx-1', name: 'Socio México 1 · por confirmar',
    title: 'Tu bienvenida: $1,000 MXN sin depósito',
    description: 'Descubre el bono por registro y comienza sin un depósito inicial. Consulta cómo activarlo y sus condiciones.',
    badge: 'Bono Gratis', cta: 'Consultar mi bono de registro',
    bonus: '$1,000 MXN sin depósito por registro', code: 'PLAYZONE1000',
    url: 'PEGAR_AQUI_TU_LINK_AFILIADO_1',
    legalNote: '+18. Oferta de ejemplo pendiente de aprobación. Pueden aplicar verificación, requisitos de apuesta, límites y restricciones de retiro.',
  },
  {
    id: 'casino-mx-2', name: 'Socio México 2 · por confirmar',
    title: '80 giros para descubrir tu próximo favorito',
    description: 'Explora la selección de juegos de la promoción con 80 giros gratis. Revisa elegibilidad, vigencia y límites antes de registrarte.',
    badge: 'Sin Rollover', cta: 'Ver cómo activar mis 80 giros',
    bonus: '80 giros gratis sin rollover', code: 'PLAYZONE80',
    url: 'PEGAR_AQUI_TU_LINK_AFILIADO_2',
    legalNote: '+18. Ejemplo pendiente de aprobación. Confirma que la ausencia de rollover aplica a las ganancias; pueden existir límites de retiro y juegos participantes.',
  },
  {
    id: 'casino-mx-3', name: 'Socio México 3 · por confirmar',
    title: 'Dale más juego a tu primera recarga',
    description: 'Conoce el bono del 100% hasta $10,000 MXN para tu primer depósito. Compara los requisitos y decide si encaja contigo.',
    badge: 'Bono 100%', cta: 'Consultar bono de hasta $10,000',
    bonus: '100% hasta $10,000 MXN en el primer depósito', code: 'PLAYZONE100',
    url: 'PEGAR_AQUI_TU_LINK_AFILIADO_3',
    legalNote: '+18. Ejemplo pendiente de aprobación. Sujeto a depósito mínimo, rollover, vigencia y términos del socio. El bono no equivale a dinero retirable.',
  },
];

export function isAffiliateConfigured(offer: AffiliateOffer): boolean {
  if (offer.url.includes('PEGAR_AQUI_') || offer.url.includes('tu-enlace-afiliado-')) return false;
  try { return new URL(offer.url).protocol === 'https:'; } catch { return false; }
}

export const primaryAffiliate = affiliates[0];
