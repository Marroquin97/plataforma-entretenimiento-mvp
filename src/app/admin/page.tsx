'use client';
import { useEffect, useState, type FormEvent } from 'react';
import type { ManagedAffiliateOffer } from '@/lib/affiliate-types';

type AdminData = {
  users: number;
  offers: ManagedAffiliateOffer[];
  affiliateClicks: { offerId: string; source: string | null; game: string | null; _count: { _all: number } }[];
};

async function readAdmin(token: string): Promise<AdminData> {
  const response = await fetch('/api/admin', { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'No se pudo cargar el panel.');
  return data;
}

export default function AdminPage() {
  const [token, setToken] = useState('');
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let disposed = false;
    const key = sessionStorage.getItem('admin-token');
    if (key) {
      setToken(key); setBusy(true);
      readAdmin(key).then(value => { if (!disposed) setData(value); })
        .catch(e => { if (!disposed) { setError(e.message); sessionStorage.removeItem('admin-token'); } })
        .finally(() => { if (!disposed) setBusy(false); });
    }
    return () => { disposed = true; };
  }, []);
  async function enter(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try { setData(await readAdmin(token)); sessionStorage.setItem('admin-token', token); }
    catch (e) { setError(e instanceof Error ? e.message : 'Error de conexión.'); }
    finally { setBusy(false); }
  }
  function logout() { sessionStorage.removeItem('admin-token'); setData(null); setToken(''); setError(''); }
  return <main className="mx-auto min-h-screen max-w-xl bg-[#071326] p-4 pb-12 text-white">
    <a href="/" className="text-sm text-cyan-300">← Volver a PlayZone</a>
    <h1 className="mt-6 text-2xl font-black">Administrar PlayZone</h1>
    <p className="mt-2 text-sm text-slate-400">Edita las ofertas desde tu celular. Los cambios se guardan sin volver a desplegar.</p>
    {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
    {!data ? <form onSubmit={enter} className="panel mt-6 space-y-3 p-4">
      <label className="block text-sm">Token de administrador<input type="password" autoComplete="off" required value={token} onChange={e => setToken(e.target.value)} className="mt-2 w-full rounded-lg bg-[#071326] p-3" /></label>
      <button disabled={busy} className="min-h-11 w-full rounded-lg bg-blue-600 p-3 font-bold disabled:opacity-50">{busy ? 'Conectando…' : 'Entrar'}</button>
    </form> : <>
      <div className="my-5 flex items-center justify-between gap-3"><span className="text-sm">{data.users} usuarios registrados</span><button onClick={logout} className="min-h-11 rounded-lg bg-white/10 px-4 text-sm">Cerrar sesión</button></div>
      <h2 className="text-lg font-bold">Mis ofertas</h2>
      <p className="mt-1 text-xs text-slate-400">La primera oferta activa por posición aparece en los banners. Verifica las condiciones con el socio antes de activarla. Los visitantes verán los cambios al abrir la página, volver a ella o en un máximo aproximado de un minuto.</p>
      <div className="mt-4 space-y-5">{data.offers.map(offer => <OfferEditor key={offer.id} initial={offer} token={token} onSaved={saved => setData(current => current ? { ...current, offers: current.offers.map(item => item.id === saved.id ? saved : item) } : current)} />)}</div>
      <h2 className="mt-8 text-lg font-bold">Clics por oferta</h2>
      <p className="mb-3 text-xs text-slate-400">Mide visitas a los enlaces, no registros ni ganancias del socio. Los clics pueden repetirse.</p>
      {data.affiliateClicks.length ? data.affiliateClicks.map(item => <div key={`${item.offerId}:${item.source}:${item.game}`} className="panel mb-2 flex justify-between gap-3 p-3 text-xs"><span>{data.offers.find(offer => offer.id === item.offerId)?.title ?? item.offerId}<br />{item.source} · {item.game ?? 'Inicio'}</span><b className="shrink-0">{item._count._all} clics</b></div>) : <p className="text-sm text-slate-400">Todavía no hay clics.</p>}
    </>}
  </main>;
}

const fields = [
  { key: 'title', label: 'Título de la promoción', max: 160 },
  { key: 'badge', label: 'Insignia', max: 40 },
  { key: 'description', label: 'Descripción', max: 700 },
  { key: 'promoCode', label: 'Código promocional (opcional)', max: 80 },
  { key: 'url', label: 'Enlace de afiliado HTTPS', max: 2048 },
  { key: 'ctaText', label: 'Texto del botón', max: 100 },
  { key: 'legalNote', label: 'Condiciones y aviso +18', max: 1000 },
] as const;

function OfferEditor({ initial, token, onSaved }: { initial: ManagedAffiliateOffer; token: string; onSaved: (offer: ManagedAffiliateOffer) => void }) {
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage(''); setFailed(false);
    try {
      const response = await fetch('/api/admin/affiliates', { method: 'PATCH', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(draft) });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'No se pudo guardar.');
      // Keep the editor mounted so the success message and focus are preserved.
      setDraft(data.offer); setMessage(data.offer.isActive ? 'Guardado. Oferta activa.' : 'Guardado. Oferta desactivada.');
      onSaved(data.offer);
    } catch (e) { setFailed(true); setMessage(e instanceof Error ? e.message : 'Error de conexión. Tus cambios siguen en el formulario.'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={save} className="panel space-y-3 p-4">
    <h3 className="font-bold">Oferta {draft.slot} <span className="text-xs text-cyan-300">· {initial.isActive ? 'Publicada' : 'Desactivada'}</span></h3>
    <fieldset disabled={busy} className="space-y-3 disabled:opacity-60">
      {fields.map(field => <label key={field.key} className="block text-sm">{field.label}
        {field.key === 'description' || field.key === 'legalNote' ? <textarea rows={3} maxLength={field.max} value={draft[field.key]} onChange={e => setDraft({ ...draft, [field.key]: e.target.value })} className="mt-1 w-full rounded-lg bg-[#071326] p-3 text-base" /> : <input type="text" inputMode={field.key === 'url' ? 'url' : 'text'} autoCapitalize={field.key === 'url' ? 'none' : undefined} spellCheck={field.key !== 'url'} maxLength={field.max} value={draft[field.key]} onChange={e => setDraft({ ...draft, [field.key]: e.target.value })} className="mt-1 w-full rounded-lg bg-[#071326] p-3 text-base" />}
      </label>)}
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={draft.isActive} onChange={e => setDraft({ ...draft, isActive: e.target.checked })} className="h-5 w-5" />Activar oferta en la web</label>
      <button className="min-h-12 w-full rounded-lg bg-cyan-400 p-3 font-bold text-slate-950">{busy ? 'Guardando…' : 'Guardar cambios'}</button>
    </fieldset>
    {message && <p role={failed ? 'alert' : 'status'} className={`text-sm ${failed ? 'text-rose-300' : 'text-emerald-300'}`}>{message}</p>}
  </form>;
}
