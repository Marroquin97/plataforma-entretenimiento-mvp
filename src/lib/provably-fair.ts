import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';

import { requireConfiguredSecret } from './runtime-secrets.mjs';

const key = () => createHash('sha256').update(requireConfiguredSecret('PF_ENCRYPTION_KEY')).digest();
export function newSeed() {
  const serverSeed = randomBytes(32).toString('hex');
  return { serverSeed, serverSeedHash: createHash('sha256').update(serverSeed).digest('hex') };
}
export function encryptSeed(seed: string) {
  const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(seed, 'utf8'), cipher.final()]);
  return `${iv.toString('hex')}.${cipher.getAuthTag().toString('hex')}.${encrypted.toString('hex')}`;
}
export function decryptSeed(value: string) {
  const [iv, tag, encrypted] = value.split('.'); const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'hex'));
  decipher.setAuthTag(Buffer.from(tag, 'hex')); return Buffer.concat([decipher.update(Buffer.from(encrypted, 'hex')), decipher.final()]).toString('utf8');
}
export function fairBlock(seed: string, clientSeed: string, nonce: number, cursor = 0) {
  return createHmac('sha256', seed).update(`${clientSeed}:${nonce}:${cursor}`).digest();
}
export function fairUnit(seed: string, clientSeed: string, nonce: number, cursor = 0) {
  return fairBlock(seed, clientSeed, nonce, cursor).readUIntBE(0, 6) / 0x1000000000000;
}
