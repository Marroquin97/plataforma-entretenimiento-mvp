// Never silently use an example value for real data. Values are not trimmed,
// logged, regenerated, or rotated: changing an encryption key can make stored
// ciphertext unreadable.
const placeholders = {
  ADMIN_TOKEN: new Set(['cambia-esto-en-local']),
  PF_ENCRYPTION_KEY: new Set(['genera-una-clave-aleatoria-segura','local-sandbox-key-change-before-deploy']),
  CRASH_RUNTIME_TOKEN: new Set(['genera-otro-token-aleatorio']),
};
export function configuredSecret(name, env = process.env) {
  const value = env[name];
  if (typeof value !== 'string' || !value.trim() || placeholders[name]?.has(value.trim())) return undefined;
  return value;
}
export function requireConfiguredSecret(name, env = process.env) {
  const value = configuredSecret(name, env);
  if (!value) throw new Error(`Missing or unsafe secret configuration: ${name}`);
  return value;
}
export function validateRuntimeSecrets(env = process.env) {
  if (!env.DATABASE_URL) return;
  requireConfiguredSecret('PF_ENCRYPTION_KEY',env);
  requireConfiguredSecret('CRASH_RUNTIME_TOKEN',env);
  // An absent or placeholder ADMIN_TOKEN disables the administration routes,
  // rather than taking the whole public application offline.
}
