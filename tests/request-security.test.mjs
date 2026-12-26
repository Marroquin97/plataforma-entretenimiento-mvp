import test from 'node:test';
import assert from 'node:assert/strict';
import { configuredOrigins, allowedRequestOrigin, allowedHttpRequest } from '../src/lib/request-security.mjs';

const origins = configuredOrigins({ NODE_ENV: 'production', RENDER_EXTERNAL_URL: 'https://app.onrender.test', PUBLIC_APP_ORIGINS: 'https://playzone.test, https://staging.test/' });

test('only exact configured browser origins are accepted', () => {
  for (const origin of ['https://app.onrender.test', 'https://playzone.test', 'https://staging.test']) assert.equal(allowedRequestOrigin({ origin }, origins), true);
  for (const origin of ['null', '', 'https://playzone.test.evil.test', 'http://playzone.test', 'https://playzone.test:444', 'https://playzone.test/path', 'https://evil.test', 'http://localhost:3000']) assert.equal(allowedRequestOrigin({ origin }, origins), false);
  assert.equal(allowedRequestOrigin({ origin: ['https://playzone.test'] }, origins), false);
});

test('origin-less same-origin and authenticated loopback clients remain supported', () => {
  assert.equal(allowedRequestOrigin({}, origins), true);
  assert.equal(allowedRequestOrigin({ 'sec-fetch-site': 'same-origin' }, origins), true);
  assert.equal(allowedRequestOrigin({ 'sec-fetch-site': 'cross-site' }, origins), false);
  assert.equal(allowedRequestOrigin({ origin: 'https://evil.test', host: 'evil.test', 'x-forwarded-host': 'playzone.test' }, origins), false);
});

test('unsafe HTTP methods reject unknown origins but public reads are unchanged', () => {
  for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) {
    assert.equal(allowedHttpRequest(method, { origin: 'https://evil.test' }, origins), false);
    assert.equal(allowedHttpRequest(method, { origin: 'https://playzone.test' }, origins), true);
    assert.equal(allowedHttpRequest(method, {}, origins), true);
  }
  for (const method of ['GET', 'HEAD', 'OPTIONS']) assert.equal(allowedHttpRequest(method, { origin: 'https://evil.test' }, origins), true);
});

test('local defaults work without trusting arbitrary hosts or ports', () => {
  const local = configuredOrigins({ NODE_ENV: 'production' }, 3456);
  assert.equal(local.has('http://localhost:3456'), true);
  assert.equal(local.has('http://127.0.0.1:3456'), true);
  assert.equal(local.has('http://localhost:3000'), false);
  assert.equal(local.has('http://evil.test:3456'), false);
});

test('invalid origins fail closed before the server starts', () => {
  for (const value of ['*', 'not-a-url', 'file:///tmp', 'https://user:pass@host.test', 'https://host.test/path', 'https://host.test/?a=b', 'https://host.test/#x']) assert.throws(()=>configuredOrigins({ PUBLIC_APP_ORIGINS: value }));
});
