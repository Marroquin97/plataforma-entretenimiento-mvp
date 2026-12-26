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
  for (const name of ['gameSnapshot', 'placeInstant', 'startMines', 'revealMine', 'cashoutMines', 'startCrashBet', 'cashoutCrash', 'autoCashoutCrash', 'changeClientSeed', 'fairForDemo']) services[name] = async (...args) => { calls.push({ name, args }); return { ok: true }; };
  const route = load('src/app/api/games/route.ts', {
    'next/server': { NextResponse: { json: (data, init) => Response.json(data, init) } },
    '@/lib/auth': { currentUser: async () => user }, '@/lib/game-service': services,
    '@/lib/token-auth': load('src/lib/token-auth.ts', { 'node:crypto': require('node:crypto') }),
    '@/lib/runtime-secrets.mjs': require('../src/lib/runtime-secrets.mjs'),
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

test('internal auto-cashout fails closed for missing and incorrect secrets', async () => {
  const old = process.env.CRASH_RUNTIME_TOKEN;
  try {
    const { route, calls } = fixture(null);
    delete process.env.CRASH_RUNTIME_TOKEN;
    assert.equal((await route.POST(request({ action: 'auto-cashout' }))).status, 401);
    process.env.CRASH_RUNTIME_TOKEN = 'test-only-internal-secret';
    assert.equal((await route.POST(request({ action: 'auto-cashout' }))).status, 401);
    assert.equal((await route.POST(new Request('https://playzone.test/api/games', {
      method: 'POST', headers: { 'x-internal-auto-cashout': 'incorrect' }, body: JSON.stringify({ action: 'auto-cashout' }),
    }))).status, 401);
    assert.equal(calls.length, 0);
  } finally {
    if (old === undefined) delete process.env.CRASH_RUNTIME_TOKEN;
    else process.env.CRASH_RUNTIME_TOKEN = old;
  }
});

test('admin authorization rejects missing and wrong secrets and disables caching', () => {
  const old = process.env.ADMIN_TOKEN;
  try {
    const token = load('src/lib/token-auth.ts', { 'node:crypto': require('node:crypto') });
    const { adminAccessError } = load('src/lib/admin-auth.ts', {
      'next/server': { NextResponse: { json: (data, init) => Response.json(data, init) } }, './token-auth': token, './runtime-secrets.mjs': require('../src/lib/runtime-secrets.mjs'),
    });
    const req = authorization => new Request('https://playzone.test/api/admin', { headers: { authorization } });
    delete process.env.ADMIN_TOKEN;
    assert.equal(adminAccessError(req('Bearer test-token')).status, 503);
    process.env.ADMIN_TOKEN = 'test-token';
    const denied = adminAccessError(req('Bearer wrong-token'));
    assert.equal(denied.status, 401);
    assert.match(denied.headers.get('cache-control'), /no-store/);
    assert.equal(adminAccessError(req('Bearer test-token')), null);
  } finally {
    if (old === undefined) delete process.env.ADMIN_TOKEN;
    else process.env.ADMIN_TOKEN = old;
  }
});

test('admin middleware does not cache authorization-scoped responses', () => {
  const { middleware } = load('src/middleware.ts', { 'next/server': { NextResponse: { next: () => new Response() } } });
  const result = middleware(new Request('https://playzone.test/api/admin/affiliates'));
  assert.match(result.headers.get('cache-control'), /private, no-store/);
  assert.equal(result.headers.get('vary'), 'Cookie, Authorization');
});

const { readAuthInput } = load('src/lib/auth-input.ts');
const authRequest = (body, headers = { 'content-type': 'application/json' }) => new Request('https://playzone.test/api/auth/login', { method: 'POST', headers, body });
test('auth accepts existing login, normalizes email, preserves password and limits display name', async () => {
  const data = { email: '  USER@Example.test ', password: '  Correct horse battery  ', displayName: ' x'.repeat(100) };
  const login = await readAuthInput(authRequest(JSON.stringify(data)), false);
  assert.deepEqual(login, { ok: true, value: { email: 'user@example.test', password: data.password, displayName: null } });
  const register = await readAuthInput(authRequest(JSON.stringify(data)), true);
  assert.equal(register.ok, true);
  assert.equal(register.value.displayName.length, 80);
  assert.equal((await readAuthInput(authRequest(JSON.stringify({ email: data.email, password: 'short' })), true)).status, 400);
  assert.equal((await readAuthInput(authRequest(JSON.stringify({ email: data.email, password: 'short' })), false)).ok, true);
});

test('auth rejects malformed JSON, null, arrays, objects and oversized credentials', async () => {
  for (const raw of ['{', 'null', '[]', '"abc"', JSON.stringify({ email: ['a@b.test'], password: 'valid-password' }), JSON.stringify({ email: 'a@b.test', password: { value: 'valid-password' } }), JSON.stringify({ email: 'a@b.test', password: '😀'.repeat(257) }), JSON.stringify({ email: 'a'.repeat(255)+'@b.test', password: 'valid-password' })]) {
    assert.equal((await readAuthInput(authRequest(raw), false)).status, 400);
  }
  assert.equal((await readAuthInput(authRequest(JSON.stringify({ email: 'a@b.test', password: 'valid-password', displayName: {} })), true)).status, 400);
  assert.equal((await readAuthInput(authRequest('{}', { 'content-type': 'text/plain' }), true)).status, 415);
});

test('auth caps declared size and streamed bytes', async () => {
  assert.equal((await readAuthInput(authRequest('{}', { 'content-type': 'application/json', 'content-length': '18000' }), true)).status, 413);
  const stream = new ReadableStream({ start(controller) { const chunk = new Uint8Array(9000); chunk.fill(32); controller.enqueue(chunk); controller.enqueue(chunk); controller.close(); } });
  const req = new Request('https://playzone.test/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: stream, duplex: 'half' });
  assert.equal((await readAuthInput(req, true)).status, 413);
});

test('malformed auth requests never access the database', async () => {
  for (const action of ['login', 'register']) {
    const route = load(`src/app/api/auth/${action}/route.ts`, {
      'next/server': { NextResponse: { json: (data, init) => Response.json(data, init) } },
      '@/lib/auth': {}, '@/lib/auth-input': { readAuthInput },
      '@/lib/account-rate-limit.mjs': require('../src/lib/account-rate-limit.mjs'),
      '@/lib/prisma': { prisma: { user: { findUnique: () => { throw Error('Unexpected database access'); }, create: () => { throw Error('Unexpected database access'); } } } },
    });
    assert.equal((await route.POST(authRequest('null'))).status, 400);
    assert.equal((await route.POST(authRequest(JSON.stringify({ email: 'a@b.test', password: 'a'.repeat(1025) })))).status, 400);
  }
});

test('legacy encrypted seed remains readable with the same key; absent key cannot encrypt', () => {
  const crypto = require('node:crypto');
  const { encryptSeed, decryptSeed } = load('src/lib/provably-fair.ts', {'node:crypto':crypto,'./runtime-secrets.mjs':require('../src/lib/runtime-secrets.mjs')});
  const old = process.env.PF_ENCRYPTION_KEY;
  try {
    const secret='test-legacy-key';
    process.env.PF_ENCRYPTION_KEY=secret;
    const seed='0123456789abcdef';
    const iv=Buffer.alloc(12,7), key=crypto.createHash('sha256').update(secret).digest();
    const cipher=crypto.createCipheriv('aes-256-gcm',key,iv);
    const data=Buffer.concat([cipher.update(seed),cipher.final()]);
    const legacy=`${iv.toString('hex')}.${cipher.getAuthTag().toString('hex')}.${data.toString('hex')}`;
    assert.equal(decryptSeed(legacy),seed);
    assert.equal(decryptSeed(encryptSeed(seed)),seed);
    delete process.env.PF_ENCRYPTION_KEY;
    assert.throws(()=>encryptSeed(seed),/PF_ENCRYPTION_KEY/);
  } finally { if(old===undefined) delete process.env.PF_ENCRYPTION_KEY; else process.env.PF_ENCRYPTION_KEY=old; }
});

test('valid internal token allows auto-cashout and known sample token is rejected',async()=>{
  const old=process.env.CRASH_RUNTIME_TOKEN;
  const {route,calls}=fixture(null);
  const req=token=>new Request('https://playzone.test/api/games',{method:'POST',headers:{'x-internal-auto-cashout':token},body:JSON.stringify({action:'auto-cashout',betId:'demo',multiplier:2})});
  try {
    process.env.CRASH_RUNTIME_TOKEN='test-only-valid-token';
    assert.equal((await route.POST(req('test-only-valid-token'))).status,200);
    assert.deepEqual(calls,[{name:'autoCashoutCrash',args:['demo',2]}]);
    process.env.CRASH_RUNTIME_TOKEN='genera-otro-token-aleatorio';
    assert.equal((await route.POST(req('genera-otro-token-aleatorio'))).status,401);
    assert.equal(calls.length,1);
  }finally{if(old===undefined)delete process.env.CRASH_RUNTIME_TOKEN;else process.env.CRASH_RUNTIME_TOKEN=old;}
});

test('login performs password work for unknown accounts and throttles before database access',async()=>{
  let lookups=0,verifications=0,blocked=false;
  const route=load('src/app/api/auth/login/route.ts',{
    'next/server':{NextResponse:{json:(data,init)=>Response.json(data,init)}},
    '@/lib/auth-input':{readAuthInput},
    '@/lib/account-rate-limit.mjs':{checkLoginAccount:()=>({allowed:!blocked,retryAfter:30})},
    '@/lib/prisma':{prisma:{user:{findUnique:async()=>{lookups++;return null;}}}},
    '@/lib/auth':{verifyPassword:async(password,hash)=>{verifications++;assert.match(hash,/^[a-f0-9]{32}:[a-f0-9]{128}$/);return false;},createSession:()=>{throw Error('Unexpected session');}}
  });
  const req=()=>authRequest(JSON.stringify({email:'unknown@example.test',password:'any-password'}));
  assert.equal((await route.POST(req())).status,401);
  blocked=true;
  const response=await route.POST(req());
  assert.equal(response.status,429);
  assert.equal(response.headers.get('retry-after'),'30');
  assert.equal(lookups,1);
  assert.equal(verifications,1);
});

test('stakes accept legitimate hundredths and reject coercion or fractional cents',()=>{
  const {validateStake}=load('src/lib/game-service.ts',{'@prisma/client':{},'@/lib/prisma':{},'@/lib/provably-fair':{},'@/lib/game-engine':{}});
  for(const amount of [1,1.1,1.01,1.13,10.29,9999.99,10000])assert.equal(validateStake(amount),amount);
  for(const amount of [true,'1',[1],{},null,undefined,NaN,Infinity,0,10001,1.001,1.005])assert.throws(()=>validateStake(amount),error=>error.status===400);
});

test('game parameters preserve valid values and reject non-finite, non-numeric or out-of-range values',()=>{
  const {validateGameParams}=load('src/lib/game-service.ts',{'@prisma/client':{},'@/lib/prisma':{},'@/lib/provably-fair':{},'@/lib/game-engine':{}});
  assert.deepEqual(validateGameParams('DICE',{chance:53.5,side:'under'}),{chance:53.5,side:'under'});
  assert.deepEqual(validateGameParams('MINES',{}),{mines:3});
  assert.deepEqual(validateGameParams('PLINKO',{rows:16,risk:'high'}),{rows:16,risk:'high'});
  assert.deepEqual(validateGameParams('LIMBO',{target:1.01}),{target:1.01});
  for(const [game,params] of [['DICE',{chance:NaN}],['DICE',{side:'other'}],['DICE',{chance:'50'}],['MINES',{mines:24.5}],['MINES',{mines:0}],['PLINKO',{rows:17}],['PLINKO',{risk:'other'}],['LIMBO',{target:0}],['LIMBO',{target:Infinity}],['FORTUNE',null],['FORTUNE',[]]])assert.throws(()=>validateGameParams(game,params),error=>error.status===400);
});

test('invalid game action or malformed object cannot access the game service',async()=>{
  const {route,calls}=fixture({id:'account-A'});
  for(const raw of ['null','[]','{',JSON.stringify({action:'unknown',game:'DICE',stake:5}),JSON.stringify({action:4})]){
    const response=await route.POST(new Request('https://playzone.test/api/games',{method:'POST',headers:{'content-type':'application/json','x-playzone-user':'account-A'},body:raw}));
    assert.equal(response.status,400);
  }
  assert.equal(calls.length,0);
});

const affiliate = load('src/lib/affiliate-types.ts');
test('affiliate preparation preserves the complete tracking URL and uses neutral copy', () => {
  const url = 'https://affiliate.example.com/track?ref=synthetic%2Fid&campaign=mx&ref=second#go';
  const fields = affiliate.prepareAffiliateLink('  Synthetic partner  ', url);
  assert.equal(fields.title, 'Synthetic partner');
  assert.equal(fields.url, url);
  assert.equal(fields.promoCode, '');
  assert.equal(affiliate.affiliateHostname(url), 'affiliate.example.com');
  assert.equal(affiliate.affiliatePublicationIssue(fields), null);
});
test('affiliate URL format rejects placeholders, unsafe schemes, credentials and local destinations', () => {
  for (const url of ['PEGAR_AQUI_TU_LINK_AFILIADO_1', 'http://example.com', 'javascript:alert(1)',
    '//example.com', 'https://a:b@example.com', 'https://localhost/path', 'https://127.1/path',
    'https://[::1]/path', 'https://host.local/path', 'https://example.invalid/path',
    'https://example.com:8443/path', 'https://example.com/a b', 'https://example.com/tu-enlace-afiliado-1']) {
    assert.equal(affiliate.validAffiliateUrl(url), false, url);
  }
  assert.equal(affiliate.prepareAffiliateLink('', 'https://example.com'), null);
});
test('unapproved examples cannot become public solely by adding an HTTPS link', () => {
  const fields = affiliate.prepareAffiliateLink('Synthetic partner', 'https://example.com/ref');
  for (const change of [{ title: 'Socio por confirmar' }, { promoCode: 'PLAYZONE1000' },
    { legalNote: 'Oferta de ejemplo pendiente de aprobación' }, { legalNote: '' }]) {
    assert.ok(affiliate.affiliatePublicationIssue({ ...fields, ...change }));
  }
});
