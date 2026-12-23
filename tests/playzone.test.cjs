const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
function load(file, mocks = {}) {
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', output)(name => {
    if (name in mocks) return mocks[name];
    throw Error(`Unexpected dependency ${name}`);
  }, module, module.exports);
  return module.exports;
}
const catalog = load('src/config/games-catalog.ts');
test('24 unique routes, 12 native variants cover the six engines, 12 external URLs', () => {
  const games = catalog.gamesCatalog;
  assert.equal(games.length, 24);
  assert.equal(new Set(games.map(g => g.id)).size, 24);
  const native = games.filter(g => g.type === 'native');
  assert.equal(native.length, 12);
  assert.equal(new Set(native.map(g => g.engine)).size, 6);
  for (const g of games.filter(g => g.type === 'embed')) assert.equal(catalog.allowedEmbedUrl(g.url), true);
  assert.equal(catalog.getGame('__proto__'), undefined);
});
test('search combines category and accent-insensitive text; favorites use stable IDs', () => {
  assert.equal(catalog.filterGames('Todos', '').length, 24);
  assert.equal(catalog.filterGames('Casino', '  NEÓN ').length, 1);
  assert.equal(catalog.filterGames('Fishing', 'plinko').length, 0);
  assert.deepEqual(catalog.filterGames('Favoritos', '', ['mines-pro']).map(g => g.id), ['mines-pro']);
  assert.equal(catalog.filterGames('Favoritos', '', []).length, 0);
  for (const category of ['Popular', 'Slot', 'Casino', 'Fishing', 'Crash/Rápidos']) assert.ok(catalog.filterGames(category, '').length);
});
test('embed allowlist rejects scripts, HTTP, credentials and lookalike hosts', () => {
  for (const url of ['javascript:alert(1)', 'http://html5.gamemonetize.co/game/', 'https://html5.gamemonetize.co.evil.test/game/', 'https://user:pass@html5.gamemonetize.co/game/', 'https://html5.gamemonetize.co:8080/game/']) assert.equal(catalog.allowedEmbedUrl(url), false);
});
function fixture(user) {
  const calls = [];
  class GameError extends Error {}
  const services = { GameError };
  for (const name of ['gameSnapshot', 'placeInstant', 'startMines', 'revealMine', 'cashoutMines', 'startCrashBet', 'cashoutCrash', 'changeClientSeed', 'fairForDemo']) services[name] = async (...args) => { calls.push({ name, args }); return { ok: true }; };
  const route = load('src/app/api/games/route.ts', {
    'next/server': { NextResponse: { json: (data, init) => Response.json(data, init) } },
    '@/lib/auth': { currentUser: async () => user }, '@/lib/game-service': services,
  });
  return { route, calls };
}
const request = (body, user) => new Request('https://playzone.test/api/games', { method: 'POST', headers: { 'content-type': 'application/json', ...(user ? { 'x-playzone-user': user } : {}) }, body: JSON.stringify(body) });
test('anonymous users cannot play', async () => {
  const { route, calls } = fixture(null);
  assert.equal((await route.POST(request({ game: 'DICE', stake: 10 }))).status, 401);
  assert.equal(calls.length, 0);
});
test('an old account tab cannot mutate the newly logged-in account', async () => {
  const { route, calls } = fixture({ id: 'account-B' });
  for (const action of ['bet', 'start-mines', 'reveal-mines', 'cashout-mines', 'start-crash', 'cashout-crash']) {
    assert.equal((await route.POST(request({ action, game: 'DICE', stake: 10 }, 'account-A'))).status, 409);
  }
  assert.equal((await route.POST(request({ game: 'DICE', stake: 10 }))).status, 409);
  assert.equal(calls.length, 0);
});
test('identity comes from session, never a body userId', async () => {
  const { route, calls } = fixture({ id: 'account-A' });
  assert.equal((await route.POST(request({ game: 'DICE', stake: 10, userId: 'account-B' }, 'account-A'))).status, 200);
  assert.equal(calls[0].name, 'placeInstant');
  assert.equal(calls[0].args.at(-1), 'account-A');
});
test('cashout and reveal always receive session ownership', async () => {
  const { route, calls } = fixture({ id: 'account-A' });
  for (const action of ['reveal-mines', 'cashout-mines', 'cashout-crash']) await route.POST(request({ action, betId: 'another-users-bet', tile: 0 }, 'account-A'));
  for (const call of calls) assert.equal(call.args.at(-1), 'account-A');
});
test('snapshot and seed changes reject stale account identity', async () => {
  const { route, calls } = fixture({ id: 'account-B' });
  assert.equal((await route.GET(new Request('https://playzone.test/api/games', { headers: { 'x-playzone-user': 'account-A' } }))).status, 409);
  assert.equal((await route.PATCH(new Request('https://playzone.test/api/games', { method: 'PATCH', headers: { 'x-playzone-user': 'account-A' }, body: JSON.stringify({ clientSeed: 'test' }) }))).status, 409);
  assert.equal(calls.length, 0);
});
test('faucet rejects mismatched accounts before accessing ledger', async () => {
  const route = load('src/app/api/faucet/route.ts', {
    'next/server': { NextResponse: { json: (data, init) => Response.json(data, init) } },
    '@/lib/auth': { currentUser: async () => ({ id: 'account-B' }) },
    '@/lib/prisma': { prisma: { $transaction() { throw Error('Must not access ledger'); } } },
  });
  assert.equal((await route.POST(request({}, 'account-A'))).status, 409);
});
test('private API responses disable caching', () => {
  const { middleware } = load('src/middleware.ts', { 'next/server': { NextResponse: { next: () => new Response() } } });
  const result = middleware(new Request('https://playzone.test/api/auth/me'));
  assert.match(result.headers.get('cache-control'), /private, no-store/);
  assert.equal(result.headers.get('vary'), 'Cookie');
});
test('service refuses another user\'s active round before writing points', async () => {
  const queries = [];
  const db = {
    gameBet: { findFirst: async ({ where }) => { queries.push(where); return where.userId === 'owner' ? { id: 'owned-round' } : null; } },
    $transaction: async fn => fn(db),
  };
  const service = load('src/lib/game-service.ts', {
    '@prisma/client': {}, '@/lib/prisma': { prisma: db }, '@/lib/provably-fair': {}, '@/lib/game-engine': {},
  });
  for (const execute of [() => service.revealMine('owned-round', 0, 'other'), () => service.cashoutMines('owned-round', 'other'), () => service.cashoutCrash('owned-round', 'other')]) {
    await assert.rejects(execute, error => error.status === 404);
  }
  assert.equal(queries.length, 3);
  for (const where of queries) { assert.equal(where.userId, 'other'); assert.equal(where.id, 'owned-round'); assert.equal(where.status, 'ACTIVE'); }
});
