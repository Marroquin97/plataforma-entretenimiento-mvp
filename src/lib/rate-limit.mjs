import { isIP } from 'node:net';

// Fixed windows with a hard memory ceiling. Blocked attempts never extend a window.
// This is intentionally process-local: PlayZone currently uses one instance, and
// a multi-instance deployment would require a shared store.
export function createRateLimiter({ limit, windowMs = 60_000, maxKeys = 4096, now = Date.now }) {
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(windowMs) || windowMs < 1 || !Number.isSafeInteger(maxKeys) || maxKeys < 1) throw new Error('Invalid rate limit');
  const entries = new Map();
  let nextCleanup = 0;
  function check(key, consume = true) {
    const time = now();
    if (time >= nextCleanup) {
      for (const [id, entry] of entries) if (entry.until <= time) entries.delete(id);
      nextCleanup = time + Math.min(windowMs, 1000);
    }
    let entry = entries.get(key);
    if (entry && entry.until <= time) { entries.delete(key); entry = undefined; }
    if (entry?.count >= limit) return { allowed: false, retryAfter: Math.max(1, Math.ceil((entry.until - time) / 1000)) };
    if (!entry && entries.size >= maxKeys) {
      // Do not evict established keys; cleanup runs at a bounded cadence.
      return { allowed: false, retryAfter: Math.max(1, Math.ceil((nextCleanup - time) / 1000)) };
    }
    if (consume) {
      if (!entry) { entry = { count: 0, until: time + windowMs }; entries.set(key, entry); }
      entry.count++;
    }
    return { allowed: true, retryAfter: 0 };
  }
  return { check };
}

export const RATE_POLICIES = Object.freeze({
  login: Object.freeze({ global: 120, source: 15 }),
  register: Object.freeze({ global: 40, source: 8 }),
  admin: Object.freeze({ global: 120, source: 30 }),
  tracking: Object.freeze({ global: 300, source: 60 }),
  socket: Object.freeze({ global: 300, source: 45 }),
});

// Render forwards X-Forwarded-For, but its exact trusted hop chain must be
// verified in staging. Never trust caller-controlled headers by default.
export function configuredProxyHops(env = process.env) {
  const value = env.RATE_LIMIT_TRUST_PROXY_HOPS;
  if (value == null || value === '') return env.RENDER_EXTERNAL_URL || env.RENDER === 'true' ? null : 0;
  if (!/^[0-5]$/.test(value)) throw new Error('Invalid RATE_LIMIT_TRUST_PROXY_HOPS (expected 0–5)');
  return Number(value);
}

function normalizedIp(input) {
  if (typeof input !== 'string') return undefined;
  const ip = input.trim();
  if (isIP(ip) === 4) return ip;
  if (isIP(ip) !== 6 || ip.includes('%')) return undefined;
  // Canonicalize alternate spellings and IPv4-mapped IPv6; group IPv6 by /64
  // so changing the interface identifier does not bypass the source limit.
  const canonical = new URL(`http://[${ip}]`).hostname.slice(1, -1);
  const [left, right] = canonical.split('::');
  const before = left ? left.split(':') : [];
  const after = right ? right.split(':') : [];
  const segments = right === undefined ? before : [...before, ...Array(8 - before.length - after.length).fill('0'), ...after];
  if (segments.length !== 8) return undefined;
  if (segments.slice(0,5).every(p => parseInt(p,16) === 0) && parseInt(segments[5],16) === 65535) {
    const a = parseInt(segments[6],16), b = parseInt(segments[7],16);
    return `${a >>> 8}.${a & 255}.${b >>> 8}.${b & 255}`;
  }
  return `${segments.slice(0,4).map(p => parseInt(p,16).toString(16)).join(':')}::/64`;
}

export function requestSource(req, proxyHops) {
  if (proxyHops === null) return undefined; // global-only until Render's boundary is verified
  if (proxyHops === 0) return normalizedIp(req.socket?.remoteAddress) || 'unverified';
  const header = req.headers?.['x-forwarded-for'];
  if (typeof header !== 'string' || header.length > 1024) return 'unverified';
  const hops = header.split(',');
  if (hops.length < proxyHops) return 'unverified';
  const trustedSuffix = hops.slice(-proxyHops);
  if (trustedSuffix.some(hop => !normalizedIp(hop))) return 'unverified';
  return normalizedIp(trustedSuffix[0]) || 'unverified';
}

export function httpRatePolicy(method, target) {
  if (!method || method === 'OPTIONS') return undefined;
  let path;
  try { path = decodeURIComponent(new URL(target?.startsWith('/') ? `http://localhost${target}` : target || '/', 'http://localhost').pathname).replace(/\/{2,}/g,'/').replace(/\/$/,'').toLowerCase(); }
  catch { return undefined; }
  if (method === 'POST' && path === '/api/auth/login') return 'login';
  if (method === 'POST' && path === '/api/auth/register') return 'register';
  if (path === '/api/admin' || path.startsWith('/api/admin/')) return 'admin';
  if (method === 'POST' && path === '/api/track-click') return 'tracking';
  // Never throttle gameplay or authenticated internal Crash settlement here.
  return undefined;
}

export function createRequestLimits(policies = RATE_POLICIES, now = Date.now) {
  const limits = new Map(Object.entries(policies).map(([name, policy]) => [name, {
    global: createRateLimiter({ limit: policy.global, maxKeys: 1, now }),
    source: createRateLimiter({ limit: policy.source, now }),
  }]));
  return (name, source) => {
    const policy = limits.get(name);
    if (!policy) return { allowed: true, retryAfter: 0 };
    const global = policy.global.check('global', false);
    if (!global.allowed) return global;
    // In unverified Render mode only the global limit applies. When proxy hops
    // are configured, malformed addresses share a source bucket rather than bypass it.
    if (source) {
      const individual = policy.source.check(source);
      if (!individual.allowed) return individual;
    }
    return policy.global.check('global');
  };
}
