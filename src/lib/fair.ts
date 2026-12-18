import { createHash, randomBytes } from 'node:crypto';
export function createRound() { const serverSeed = randomBytes(32).toString('hex'); const clientSeed = randomBytes(12).toString('hex'); const nonce = Date.now(); const hash = createHash('sha256').update(`${serverSeed}:${clientSeed}:${nonce}`).digest('hex'); const value = parseInt(hash.slice(0, 8), 16) / 0xffffffff; return { serverSeed, clientSeed, nonce, hash, value }; }
export function crashMultiplier(value: number) { return Math.max(1, Math.floor((99 / (1 - value)) * 100) / 100); }
