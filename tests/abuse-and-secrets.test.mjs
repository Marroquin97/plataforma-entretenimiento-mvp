import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter, configuredProxyHops, requestSource, httpRatePolicy, createRequestLimits } from '../src/lib/rate-limit.mjs';
import { configuredSecret, requireConfiguredSecret, validateRuntimeSecrets } from '../src/lib/runtime-secrets.mjs';
import { checkLoginAccount } from '../src/lib/account-rate-limit.mjs';

test('fixed window limits reset without extending lockout on denied attempts', () => {
  let time=0;
  const limiter=createRateLimiter({limit:2,windowMs:60_000,now:()=>time});
  assert.equal(limiter.check('a').allowed,true);
  assert.equal(limiter.check('a').allowed,true);
  time=1000;
  assert.deepEqual(limiter.check('a'),{allowed:false,retryAfter:59});
  assert.equal(limiter.check('b').allowed,true);
  time=60_000;
  assert.equal(limiter.check('a').allowed,true);
});

test('memory ceiling does not evict active keys or permit bypass', () => {
  let time=0;
  const limiter=createRateLimiter({limit:1,windowMs:1000,maxKeys:2,now:()=>time});
  assert.equal(limiter.check('a').allowed,true);
  assert.equal(limiter.check('b').allowed,true);
  assert.equal(limiter.check('c').allowed,false);
  assert.equal(limiter.check('a').allowed,false);
  time=1000;
  assert.equal(limiter.check('c').allowed,true);
});

test('separate global and source budgets, rejected source does not exhaust global',()=>{
  let time=0;
  const check=createRequestLimits({login:{global:3,source:1},register:{global:3,source:1}},()=>time);
  assert.equal(check('login','a').allowed,true);
  for(let i=0;i<10;i++) assert.equal(check('login','a').allowed,false);
  assert.equal(check('login','b').allowed,true);
  assert.equal(check('login',undefined).allowed,true);
  assert.equal(check('login','c').allowed,false);
  assert.equal(check('register','a').allowed,true);
  time=60_000;
  assert.equal(check('login','a').allowed,true);
});

test('direct clients cannot forge source; forwarded sources require explicit trusted hops',()=>{
  const req=(value,address='::ffff:192.0.2.8')=>({headers:{'x-forwarded-for':value},socket:{remoteAddress:address}});
  assert.equal(configuredProxyHops({}),0);
  assert.equal(configuredProxyHops({RENDER_EXTERNAL_URL:'https://example.test'}),null);
  assert.equal(configuredProxyHops({RATE_LIMIT_TRUST_PROXY_HOPS:'2'}),2);
  assert.throws(()=>configuredProxyHops({RATE_LIMIT_TRUST_PROXY_HOPS:'true'}));
  assert.equal(requestSource(req('198.51.100.9'),0),'192.0.2.8');
  assert.equal(requestSource(req('198.51.100.9'),null),undefined);
  assert.equal(requestSource(req('198.51.100.9, 203.0.113.7'),1),'203.0.113.7');
  assert.equal(requestSource(req('203.0.113.4, 198.51.100.9, 203.0.113.7'),2),'198.51.100.9');
  assert.equal(requestSource(req('bad, 203.0.113.7'),2),'unverified');
  assert.equal(requestSource(req(undefined),1),'unverified');
  assert.equal(requestSource(req('', '2001:db8:abcd:12::1'),0),requestSource(req('', '2001:0db8:abcd:0012::99'),0));
});

test('targeted policy protects auth/admin/tracking and leaves game and health traffic unchanged',()=>{
  assert.equal(httpRatePolicy('POST','/api/auth/login?x=1'),'login');
  assert.equal(httpRatePolicy('POST','/api/auth/%6cogin/'),'login');
  assert.equal(httpRatePolicy('POST','//api//auth/login'),'login');
  assert.equal(httpRatePolicy('POST','/api/auth/register'),'register');
  assert.equal(httpRatePolicy('GET','/api/admin'),'admin');
  assert.equal(httpRatePolicy('PATCH','/api/admin/affiliates'),'admin');
  assert.equal(httpRatePolicy('POST','/api/track-click'),'tracking');
  for(const p of ['/api/games','/api/faucet','/api/health','/api/auth/me','/api/administrator']) assert.equal(httpRatePolicy('POST',p),undefined);
  assert.equal(httpRatePolicy('OPTIONS','/api/admin'),undefined);
});

test('login account throttle shares attempts without relying on a source',()=>{
  for(let i=0;i<12;i++) assert.equal(checkLoginAccount('limit@example.test').allowed,true);
  assert.equal(checkLoginAccount('limit@example.test').allowed,false);
  assert.equal(checkLoginAccount('other@example.test').allowed,true);
});

test('missing and known sample secrets are rejected without exposing their values',()=>{
  for(const value of [undefined,'','  ','local-sandbox-key-change-before-deploy','genera-una-clave-aleatoria-segura']) {
    assert.equal(configuredSecret('PF_ENCRYPTION_KEY',{PF_ENCRYPTION_KEY:value}),undefined);
    assert.throws(()=>requireConfiguredSecret('PF_ENCRYPTION_KEY',{PF_ENCRYPTION_KEY:value}),/^Error: Missing or unsafe secret configuration: PF_ENCRYPTION_KEY$/);
  }
  assert.equal(configuredSecret('ADMIN_TOKEN',{ADMIN_TOKEN:'cambia-esto-en-local'}),undefined);
  assert.equal(configuredSecret('CRASH_RUNTIME_TOKEN',{CRASH_RUNTIME_TOKEN:'genera-otro-token-aleatorio'}),undefined);
  assert.equal(requireConfiguredSecret('PF_ENCRYPTION_KEY',{PF_ENCRYPTION_KEY:' legacy key with spaces '}),' legacy key with spaces ');
});

test('database-backed runtime fails closed but no-database smoke mode remains usable',()=>{
  assert.doesNotThrow(()=>validateRuntimeSecrets({}));
  const db={DATABASE_URL:'postgresql://example.invalid/test'};
  assert.throws(()=>validateRuntimeSecrets(db),/PF_ENCRYPTION_KEY/);
  assert.throws(()=>validateRuntimeSecrets({...db,PF_ENCRYPTION_KEY:'test-key'}),/CRASH_RUNTIME_TOKEN/);
  assert.doesNotThrow(()=>validateRuntimeSecrets({...db,PF_ENCRYPTION_KEY:'test-key',CRASH_RUNTIME_TOKEN:'test-runtime-token'}));
});
