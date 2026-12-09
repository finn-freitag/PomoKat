import 'server-only';

import { hash, verify } from '@node-rs/argon2';

/** Argon2id mit den OWASP-Empfehlungen (19 MiB, 2 Iterationen). */
const OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const PASSWORD_MIN = 10;

export function hashPassword(pw: string): Promise<string> {
  return hash(pw, OPTS);
}

export async function verifyPassword(hashed: string, pw: string): Promise<boolean> {
  try {
    return await verify(hashed, pw);
  } catch {
    return false;
  }
}

/** Gegen Timing-Angriffe: auch bei unbekanntem Konto einen Hash prüfen. */
let dummy: Promise<string> | null = null;
export async function burnPasswordCheck(pw: string) {
  dummy ??= hashPassword('pomokat-dummy-password');
  await verifyPassword(await dummy, pw);
}

export function validatePassword(pw: string): string | null {
  if (pw.length < PASSWORD_MIN) return `Das Passwort muss mindestens ${PASSWORD_MIN} Zeichen lang sein.`;
  if (pw.length > 200) return 'Das Passwort ist zu lang.';
  return null;
}
