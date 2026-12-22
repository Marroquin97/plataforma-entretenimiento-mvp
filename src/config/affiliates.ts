export type AffiliateOffer = {
  id: string;
  name: string;
  bonus: string;
  code: string;
  url: string;
  legalNote: string;
};

// Sustituye únicamente estos placeholders antes de publicar. No pongas credenciales aquí.
export const affiliates: AffiliateOffer[] = [
  { id: 'casino-mx-1', name: 'Ejemplo pendiente MX 1', bonus: 'Bono sin depósito $1,000 MXN', code: 'PLAYZONE1000', url: 'https://tu-enlace-afiliado-1.com', legalNote: 'Ejemplo sin oferta activa. Verifica autorización y condiciones del socio antes de publicar. +18.' },
  { id: 'casino-mx-2', name: 'Ejemplo pendiente MX 2', bonus: '80 giros gratis sin rollover', code: 'PLAYZONE80', url: 'https://tu-enlace-afiliado-2.com', legalNote: 'Ejemplo sin oferta activa. Verifica autorización y condiciones del socio antes de publicar. +18.' },
  { id: 'casino-mx-3', name: 'Ejemplo pendiente MX 3', bonus: 'Bono 100% en el primer depósito', code: 'PLAYZONE100', url: 'https://tu-enlace-afiliado-3.com', legalNote: 'Ejemplo sin oferta activa. Verifica autorización y condiciones del socio antes de publicar. +18.' },
];

export const primaryAffiliate = affiliates[0];
