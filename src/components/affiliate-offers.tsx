'use client';
import { useState } from 'react';
import { affiliateDisclosure, affiliateHostname, type PublicAffiliateOffer } from '@/lib/affiliate-types';

export function AffiliateOffers({ offers, loading, unavailable, onClick }: {
  offers: PublicAffiliateOffer[]; loading: boolean; unavailable: boolean;
  onClick: (id: string, source: string) => void;
}) {
  const [copiedId, setCopiedId] = useState('');
  const [error, setError] = useState('');
  async function copy(offer: PublicAffiliateOffer) {
    try { await navigator.clipboard.writeText(offer.promoCode); setCopiedId(offer.id); setError(''); }
    catch { setError('No se pudo copiar. Selecciona el código y cópialo manualmente.'); }
  }
  return <section className="space-y-4 pt-4">
    <h1 className="text-xl font-black">Bonos México</h1>
    <p className="text-xs text-slate-400">{affiliateDisclosure} Juega con responsabilidad.</p>
    {loading ? <p role="status">Cargando ofertas…</p> : offers.length === 0 ? <p role="status" className="panel p-4 text-sm">{unavailable ? 'Ofertas temporalmente no disponibles.' : 'Todavía no hay ofertas activas. Puedes seguir jugando gratis.'}</p> : null}
    {offers.map(offer => <article key={offer.id} className="affiliate-card">
      {offer.badge && <span className="text-xs font-bold text-cyan-300">{offer.badge}</span>}
      <h2 className="mt-2 text-lg font-black">{offer.title}</h2>
      <p className="mt-2 text-sm text-slate-300">{offer.description}</p>
      {offer.promoCode && <div className="mt-3 flex flex-wrap items-center gap-2"><code className="select-all break-all text-sm">{offer.promoCode}</code><button onClick={() => copy(offer)} className="min-h-11 rounded-lg bg-white/10 px-3 text-xs">{copiedId === offer.id ? 'Copiado ✓' : 'Copiar código'}</button></div>}
      <p className="mt-3 break-all text-xs text-slate-400">Sitio externo: {affiliateHostname(offer.url)}</p>
      <p className="mt-1 text-xs text-slate-400">{offer.legalNote}</p>
      <a href={offer.url} target="_blank" rel="noopener noreferrer sponsored" onClick={() => onClick(offer.id, 'bonos-mexico')} className="mt-3 block rounded-lg bg-cyan-400 p-3 text-center text-sm font-black text-slate-950">{offer.ctaText}</a>
    </article>)}
    {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
  </section>;
}
