 'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { allowedEmbedUrl, type EmbedGame } from '@/config/games-catalog';
export default function EmbedRoom({ game }: { game: EmbedGame }) {
  const [playing, setPlaying] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const frame = useRef<HTMLIFrameElement>(null);
  return <main className="mx-auto min-h-screen max-w-5xl p-4 text-white">
    <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950 p-3">
      <Link href="/" prefetch={false}>← Catálogo</Link><h1 className="font-bold">{game.icon} {game.name}</h1>
      {playing && <button onClick={() => frame.current?.requestFullscreen?.().catch(() => setError('Pantalla completa no disponible en este navegador.'))}>Pantalla completa</button>}
    </header>
    <p className="my-4 text-sm text-slate-300">Juego externo gratuito. Sus puntos y progreso son independientes de tus PTS de PlayZone. Puede incluir publicidad del proveedor.</p>
    {playing && allowedEmbedUrl(game.url) ? <iframe key={attempt} ref={frame} title={game.name} src={game.url}
      className="h-[75dvh] min-h-96 w-full rounded-2xl border border-slate-700 bg-slate-950"
      sandbox="allow-scripts allow-same-origin allow-pointer-lock" allow="fullscreen; autoplay" allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin" onError={() => setError('El proveedor no respondió. Intenta cargar de nuevo.')} />
      : <div className={`grid min-h-96 place-content-center gap-6 rounded-2xl bg-gradient-to-br ${game.color} text-center`}>
        <span className="text-8xl" aria-hidden="true">{game.icon}</span>
        <button disabled={!allowedEmbedUrl(game.url)} className="rounded-xl bg-white px-6 py-3 font-bold text-slate-950 disabled:opacity-50" onClick={() => setPlaying(true)}>Jugar gratis</button>
        {!allowedEmbedUrl(game.url) && <p>Juego temporalmente no disponible.</p>}
      </div>}
    {error && <p role="alert" className="my-3 text-amber-300">{error}</p>}
    {playing && <button className="mt-4 rounded-lg bg-slate-800 p-3" onClick={() => { setError(''); setAttempt(n => n + 1); }}>¿No carga? Reintentar</button>}
  </main>;
}
