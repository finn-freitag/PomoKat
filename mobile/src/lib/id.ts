import * as Crypto from 'expo-crypto';

/** Globale, sync-sichere ID für alle Datensätze. */
export function uuid(): string {
  return Crypto.randomUUID();
}

// Ohne leicht verwechselbare Zeichen (0/o, 1/l/i) – gut abtippbar vom Alu-Schild.
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';

/**
 * Kurze, unveränderliche Baum-ID für QR-Plaketten (z. B. "x8k2").
 * Später wird sie von der Cloud als globale Kurz-URL /b/<id> verwendet.
 */
export function shortId(length = 5): string {
  const bytes = Crypto.getRandomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}
