// Run after npm run build. Starts only a local server with the database disabled.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { io } from 'socket.io-client';
import { once } from 'node:events';

const probe = createServer();
probe.listen(0, '127.0.0.1');
await once(probe, 'listening');
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const { DATABASE_URL, ADMIN_TOKEN, PF_ENCRYPTION_KEY, CRASH_RUNTIME_TOKEN, RENDER_EXTERNAL_URL, PUBLIC_APP_ORIGINS, RATE_LIMIT_TRUST_PROXY_HOPS, ...safeEnv } = process.env;
const child = spawn(process.execPath, ['server.mjs'], {
  env: { ...safeEnv, DATABASE_URL: '', RENDER_EXTERNAL_URL: '', NODE_ENV: 'production', HOST: '127.0.0.1', PORT: String(port), NEXT_TELEMETRY_DISABLED: '1', PUBLIC_APP_ORIGINS: base, RATE_LIMIT_TRUST_PROXY_HOPS: '0', ADMIN_TOKEN: 'local-test-only', PF_ENCRYPTION_KEY: 'local-test-only', CRASH_RUNTIME_TOKEN: 'local-test-only' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '';
child.stdout.on('data', data => { logs += data; });
child.stderr.on('data', data => { logs += data; });
try {
  let health;
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw Error(logs);
    try { health = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(500) }); break; } catch { await new Promise(resolve => setTimeout(resolve, 200)); }
  }
  assert.equal(health?.status, 503);
  assert.equal((await health.json()).database, 'not_configured');
  const post = origin => fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: 'null' });
  assert.equal((await post('https://untrusted.example')).status, 403);
  assert.equal((await post(base)).status, 400);
  // Forwarding headers supplied directly by the caller cannot evade the cap.
  for (let i=1;i<15;i++) {
    const response=await fetch(`${base}/api/auth/login`,{method:'POST',headers:{'content-type':'application/json',origin:base,'x-forwarded-for':`192.0.2.${i}`},body:'null'});
    assert.equal(response.status,400);
  }
  const limited=await post(base);
  assert.equal(limited.status,429);
  assert.ok(Number(limited.headers.get('retry-after'))>0);
  assert.equal((await fetch(`${base}/api/health`)).status,503);
  for (const transport of ['polling', 'websocket']) {
    for (const [origin, shouldConnect] of [[base, true], ['https://untrusted.example', false]]) {
      const socket = io(base, { transports: [transport], extraHeaders: { Origin: origin }, reconnection: false, timeout: 3000, forceNew: true });
      try {
        const connected = await new Promise(resolve => {
          socket.once('connect', () => resolve(true));
          socket.once('connect_error', () => resolve(false));
        });
        assert.equal(connected, shouldConnect, `${transport} ${origin}`);
      } finally { socket.disconnect(); }
    }
  }
  console.log('Local smoke test passed: no database, HTTP origin checks and rate limits, Socket.IO polling and WebSocket.');
} catch (error) {
  console.error(logs);
  throw error;
} finally {
  if (child.exitCode === null) {
    child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
    await once(child, 'exit');
    clearTimeout(timer);
  }
}
