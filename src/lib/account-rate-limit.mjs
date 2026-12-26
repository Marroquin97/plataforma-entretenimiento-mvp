import { createHmac, randomBytes } from 'node:crypto';
import { createRateLimiter } from './rate-limit.mjs';

// Across networks, limit attempts against one normalized account without
// logging or retaining its email address. No persistent data is written.
const key = randomBytes(32);
const limiter = createRateLimiter({ limit: 12, windowMs: 60_000, maxKeys: 4096 });
export function checkLoginAccount(email) {
  return limiter.check(createHmac('sha256',key).update(email).digest('hex'));
}
