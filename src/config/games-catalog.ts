export type Engine = 'CRASH' | 'MINES' | 'PLINKO' | 'DICE' | 'LIMBO' | 'FORTUNE';
export type Category = 'Popular' | 'Slot' | 'Casino' | 'Fishing' | 'Crash/Rápidos';
type BaseGame = { id: string; name: string; categories: Category[]; icon: string; color: string; subtitle: string };
export type NativeGame = BaseGame & { type: 'native'; engine: Engine };
export type EmbedGame = BaseGame & { type: 'embed'; url: string; source: string };
export type CatalogGame = NativeGame | EmbedGame;
export const gameFilters = ['Todos', 'Popular', 'Favoritos', 'Slot', 'Casino', 'Fishing', 'Crash/Rápidos'] as const;

// Theme variants share the existing server engine and its PTS rules.
// External URLs come from the publisher's public embed snippets; no PTS bridge.
export const gamesCatalog: readonly CatalogGame[] = [
  {"id": "crash", "name": "Crash", "type": "native", "engine": "CRASH", "categories": ["Popular", "Crash/Rápidos"], "icon": "🚀", "color": "from-blue-600 to-indigo-950", "subtitle": "Cohete clásico"},
  {"id": "aviator-x", "name": "Aviator X", "type": "native", "engine": "CRASH", "categories": ["Popular", "Crash/Rápidos"], "icon": "✈️", "color": "from-sky-600 to-blue-950", "subtitle": "Vuelo de puntos"},
  {"id": "mines", "name": "Mines", "type": "native", "engine": "MINES", "categories": ["Popular", "Casino"], "icon": "💣", "color": "from-amber-600 to-orange-950", "subtitle": "Descubre las gemas"},
  {"id": "mines-pro", "name": "Mines Pro", "type": "native", "engine": "MINES", "categories": ["Popular", "Casino"], "icon": "💎", "color": "from-emerald-600 to-teal-950", "subtitle": "Expedición de diamantes"},
  {"id": "plinko", "name": "Plinko", "type": "native", "engine": "PLINKO", "categories": ["Popular", "Casino"], "icon": "🔴", "color": "from-fuchsia-600 to-purple-950", "subtitle": "Elige filas y riesgo"},
  {"id": "plinko-neon", "name": "Plinko Neon", "type": "native", "engine": "PLINKO", "categories": ["Popular", "Casino"], "icon": "🟣", "color": "from-violet-600 to-indigo-950", "subtitle": "Lluvia de neón"},
  {"id": "dice", "name": "Dice", "type": "native", "engine": "DICE", "categories": ["Popular", "Casino"], "icon": "🎲", "color": "from-indigo-600 to-violet-950", "subtitle": "Elige tu probabilidad"},
  {"id": "dice-cosmic", "name": "Dice Cosmic", "type": "native", "engine": "DICE", "categories": ["Popular", "Casino"], "icon": "🌌", "color": "from-cyan-600 to-slate-950", "subtitle": "Dados entre estrellas"},
  {"id": "limbo", "name": "Limbo", "type": "native", "engine": "LIMBO", "categories": ["Popular", "Crash/Rápidos"], "icon": "📈", "color": "from-emerald-600 to-teal-950", "subtitle": "Alcanza tu objetivo"},
  {"id": "chicken-run", "name": "Chicken Run", "type": "native", "engine": "LIMBO", "categories": ["Popular", "Crash/Rápidos"], "icon": "🐔", "color": "from-orange-600 to-amber-950", "subtitle": "Salto al multiplicador"},
  {"id": "fortune", "name": "Fortune", "type": "native", "engine": "FORTUNE", "categories": ["Popular", "Slot"], "icon": "🎰", "color": "from-fuchsia-600 to-purple-950", "subtitle": "Símbolos y fichas"},
  {"id": "azteca-fortune", "name": "Azteca Fortune", "type": "native", "engine": "FORTUNE", "categories": ["Popular", "Slot"], "icon": "🌞", "color": "from-yellow-600 to-emerald-950", "subtitle": "Tesoro del sol"},
  {"id": "blackjack-master", "name": "Blackjack Master", "type": "embed", "categories": ["Casino"], "icon": "🃏", "color": "from-rose-600 to-purple-950", "subtitle": "HTML5 · puntos independientes", "url": "https://html5.gamemonetize.co/zdm1065hfjtwlwlht351su6o1zrre2pd/", "source": "https://gamemonetize.com/blackjack-master-game"},
  {"id": "mega-casino-mania", "name": "Mega Casino Mania", "type": "embed", "categories": ["Slot"], "icon": "🎰", "color": "from-rose-600 to-purple-950", "subtitle": "HTML5 · puntos independientes", "url": "https://html5.gamemonetize.co/sdecq283ad94qy2m36vlhair5fvljar0/", "source": "https://gamemonetize.com/mega-casino-mania-game"},
  {"id": "lucky-vegas-slots", "name": "Lucky Vegas Slots", "type": "embed", "categories": ["Slot"], "icon": "🎰", "color": "from-rose-600 to-purple-950", "subtitle": "HTML5 · puntos independientes", "url": "https://html5.gamemonetize.co/bnmf23gsgsr8mmo0wrih2ywhrgieimho/", "source": "https://gamemonetize.com/lucky-vegas-slots-game"},
  {"id": "slot-machine-the-fruit", "name": "Slot Machine The Fruit", "type": "embed", "categories": ["Slot"], "icon": "🎰", "color": "from-rose-600 to-purple-950", "subtitle": "HTML5 · puntos independientes", "url": "https://html5.gamemonetize.co/haz2w1i361txqsy34zs07gcvqs8ciclq/", "source": "https://gamemonetize.com/slot-machine-the-fruit-game"},
  {"id": "billionaire-slots-casino", "name": "Billionaire Slots Casino", "type": "embed", "categories": ["Slot"], "icon": "🎰", "color": "from-rose-600 to-purple-950", "subtitle": "HTML5 · puntos independientes", "url": "https://html5.gamemonetize.co/tbyceeiz5qi44woonxbc0tyjpw0apc4f/", "source": "https://gamemonetize.com/billionaire-slots-casino-game"},
  {"id": "pinata-fiesta-slots", "name": "Pinata Fiesta Slots", "type": "embed", "categories": ["Slot"], "icon": "🎰", "color": "from-rose-600 to-purple-950", "subtitle": "HTML5 · puntos independientes", "url": "https://html5.gamemonetize.co/xdyftm223gh5010i1kh0620m39g4oxiy/", "source": "https://gamemonetize.com/pinata-fiesta-slots-game"},
  {"id": "fortune-wheel", "name": "Fortune Wheel", "type": "embed", "categories": ["Casino"], "icon": "🎡", "color": "from-rose-600 to-purple-950", "subtitle": "HTML5 · puntos independientes", "url": "https://html5.gamemonetize.co/cv2w7hxjjdhhof9xs344kpnjalgob99c/", "source": "https://gamemonetize.com/fortune-wheel-game"},
  {"id": "fishing-hunter", "name": "Fishing Hunter", "type": "embed", "categories": ["Fishing"], "icon": "🐠", "color": "from-cyan-600 to-blue-950", "subtitle": "HTML5 · puntos independientes", "url": "https://html5.gamemonetize.co/lyu38mmiseaoepxxnlwy7318ndfzey6r/", "source": "https://gamemonetize.com/fishing-hunter-game"},
  {"id": "fishing-game", "name": "Fishing Game", "type": "embed", "categories": ["Fishing"], "icon": "🐠", "color": "from-cyan-600 to-blue-950", "subtitle": "HTML5 · puntos independientes", "url": "https://html5.gamemonetize.co/mxxc0gsd7ys0njxb8c9gimcg9br9qdqd/", "source": "https://gamemonetize.com/fishing-game-game"},
  {"id": "fish-for-millions", "name": "Fish For Millions", "type": "embed", "categories": ["Fishing"], "icon": "🐠", "color": "from-cyan-600 to-blue-950", "subtitle": "HTML5 · puntos independientes", "url": "https://html5.gamemonetize.co/sr0vwfj04jigyf82rsj5dqiswwq8esz6/", "source": "https://gamemonetize.com/fish-for-millions-game"},
  {"id": "deep-fishing", "name": "Deep Fishing", "type": "embed", "categories": ["Fishing"], "icon": "🐠", "color": "from-cyan-600 to-blue-950", "subtitle": "HTML5 · puntos independientes", "url": "https://html5.gamemonetize.co/o31f2iks57rh1uzsxyr90cvxof9dbgxf/", "source": "https://gamemonetize.com/deep-fishing-game"},
  {"id": "fish-master", "name": "Fish Master", "type": "embed", "categories": ["Fishing"], "icon": "🐠", "color": "from-cyan-600 to-blue-950", "subtitle": "HTML5 · puntos independientes", "url": "https://html5.gamemonetize.co/1xhcqbonnmw8i8zn6kovy66mk3u1b15i/", "source": "https://gamemonetize.com/fish-master-game"},
];
export function getGame(id: string) { return gamesCatalog.find(game => game.id === id); }
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export function filterGames(filter: string, query: string, favorites: readonly string[] = []) {
  const search = normalize(query);
  return gamesCatalog.filter(game =>
    (filter === 'Todos' || (filter === 'Favoritos' ? favorites.includes(game.id) : game.categories.includes(filter as Category))) &&
    normalize(`${game.name} ${game.subtitle} ${game.categories.join(' ')}`).includes(search));
}
export function allowedEmbedUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      ['html5.gamemonetize.co', 'html5.gamemonetize.games', 'html5.gamedistribution.com'].includes(url.hostname);
  } catch { return false; }
}
