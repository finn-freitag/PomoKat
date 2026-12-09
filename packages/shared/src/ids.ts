/**
 * Kurze, unveränderliche Baum-ID für QR-Plaketten (z. B. "3tgsp").
 * Ohne leicht verwechselbare Zeichen (0/o, 1/l/i) – gut abtippbar vom Alu-Schild.
 */
export const SHORT_ID_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
export const SHORT_ID_LENGTH = 5;

const SHORT_ID_RE = new RegExp(`^[${SHORT_ID_ALPHABET}]{4,8}$`);

export function isValidShortId(s: string): boolean {
  return SHORT_ID_RE.test(s);
}

/** Erzeugt eine Kurz-ID aus Zufallsbytes (die Zufallsquelle kommt von der Plattform). */
export function shortIdFromBytes(bytes: ArrayLike<number>, length = SHORT_ID_LENGTH): string {
  let out = '';
  for (let i = 0; i < length; i++) out += SHORT_ID_ALPHABET[bytes[i] % SHORT_ID_ALPHABET.length];
  return out;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(s: unknown): s is string {
  return typeof s === 'string' && UUID_RE.test(s);
}
