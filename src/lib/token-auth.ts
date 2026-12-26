import { createHash, timingSafeEqual } from 'node:crypto';

export function matchesSecret(presented: string | null, expected: string | undefined): boolean {
  if (!presented || !expected) return false;
  // Fixed-length digests avoid disclosing secret length via the comparison.
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(presented), digest(expected));
}
