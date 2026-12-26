// Never derive trusted origins from an unverified Host or X-Forwarded-Host.
export function configuredOrigins(env = process.env, port = 3000) {
  const values = [env.RENDER_EXTERNAL_URL, ...(env.PUBLIC_APP_ORIGINS || '').split(',')];
  if (env.NODE_ENV !== 'production' || (!env.RENDER_EXTERNAL_URL && !env.PUBLIC_APP_ORIGINS)) {
    values.push(`http://localhost:${port}`, `http://127.0.0.1:${port}`, `http://[::1]:${port}`);
  }
  const allowed = new Set();
  for (const value of values) {
    if (!value?.trim()) continue;
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw new Error('Invalid application origin configuration; use HTTP(S) origins only.');
    }
    allowed.add(url.origin);
  }
  return allowed;
}

export function allowedRequestOrigin(headers, allowed) {
  const origin = headers.origin;
  if (origin !== undefined) return typeof origin === 'string' && allowed.has(origin);
  // Origin-less same-origin polling and non-browser clients (including Crash's
  // authenticated loopback request) remain supported. This is not authentication.
  return headers['sec-fetch-site'] !== 'cross-site';
}

export function allowedHttpRequest(method, headers, allowed) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return true;
  return allowedRequestOrigin(headers, allowed);
}
