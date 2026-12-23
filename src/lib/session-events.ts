// Only an invalidation marker is shared; never store session tokens or balances.
export const SESSION_EVENT = 'playzone:session-change';
export function announceSessionChange() {
  try { localStorage.setItem(SESSION_EVENT, `${Date.now()}:${Math.random()}`); } catch {}
}
export function watchSessionChange(onChange: () => void) {
  const listener = (event: StorageEvent) => { if (event.key === SESSION_EVENT) onChange(); };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}
