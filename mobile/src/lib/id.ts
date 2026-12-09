import * as Crypto from 'expo-crypto';

import { SHORT_ID_LENGTH, shortIdFromBytes } from '@pomokat/shared';

/** Globale, sync-sichere ID für alle Datensätze. */
export function uuid(): string {
  return Crypto.randomUUID();
}

/**
 * Kurze, unveränderliche Baum-ID für QR-Plaketten (z. B. "3tgsp").
 * Entsteht offline; bei einer Kollision vergibt die Cloud beim ersten Sync eine neue.
 */
export function shortId(length = SHORT_ID_LENGTH): string {
  return shortIdFromBytes(Crypto.getRandomBytes(length), length);
}
