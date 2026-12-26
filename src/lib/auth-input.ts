const MAX_BODY_BYTES = 16 * 1024;
const MAX_PASSWORD_BYTES = 1024;
const encoder = new TextEncoder();

type AuthInput = { email: string; password: string; displayName: string | null };
type AuthResult = { ok: true; value: AuthInput } | { ok: false; status: number; error: string };
const invalid = (error: string, status = 400): AuthResult => ({ ok: false, status, error });

export async function readAuthInput(request: Request, registering: boolean): Promise<AuthResult> {
  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return invalid('Se requiere application/json.', 415);
  const length = request.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES)) {
    return invalid('Solicitud demasiado grande.', 413);
  }
  if (!request.body) return invalid('Solicitud inválida.');
  const reader = request.body.getReader();
  let body: unknown;
  try {
    let size = 0;
    let raw = '';
    const decoder = new TextDecoder('utf-8', { fatal: true });
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => {});
        return invalid('Solicitud demasiado grande.', 413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    body = JSON.parse(raw);
  } catch {
    return invalid('Solicitud inválida.');
  } finally {
    reader.releaseLock();
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return invalid('Solicitud inválida.');
  const { email: rawEmail, password, displayName: rawName } = body as Record<string, unknown>;
  if (typeof rawEmail !== 'string' || typeof password !== 'string') return invalid('Correo o contraseña inválidos.');
  const email = rawEmail.trim().toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return invalid('Correo inválido.');
  if (!password || encoder.encode(password).byteLength > MAX_PASSWORD_BYTES) return invalid('Contraseña inválida.');
  if (registering && password.length < 10) return invalid('La contraseña debe tener al menos 10 caracteres.');
  if (registering && rawName != null && typeof rawName !== 'string') return invalid('Nombre inválido.');
  const displayName = registering && typeof rawName === 'string' ? rawName.trim().slice(0, 80) || null : null;
  return { ok: true, value: { email, password, displayName } };
}
