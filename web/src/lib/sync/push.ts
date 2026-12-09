import 'server-only';

import { sql } from 'drizzle-orm';

import { SYNC_PROTOCOL_VERSION, type PushChange, type PushResponse } from '@pomokat/shared';
import { db } from '../db';
import { applyChanges } from '../data/mutate';

export const MAX_PUSH = 1000;

export class PushError extends Error {}

/** Push: Änderungen der App anwenden (Rechte- und Feldprüfung in applyChange). */
export async function push(userId: string, body: unknown): Promise<PushResponse> {
  const b = body as { protocol?: number; changes?: unknown };
  if (!b || !Array.isArray(b.changes)) throw new PushError('changes fehlt');
  if (b.protocol != null && b.protocol > SYNC_PROTOCOL_VERSION) throw new PushError('Bitte die Cloud aktualisieren (neueres Sync-Protokoll).');
  if (b.changes.length > MAX_PUSH) throw new PushError(`Höchstens ${MAX_PUSH} Änderungen pro Anfrage`);
  const changes = b.changes.filter((c): c is PushChange => !!c && typeof c === 'object' && typeof (c as PushChange).table === 'string' && typeof (c as PushChange).id === 'string');
  const [u] = await db.execute<{ display_name: string }>(sql`SELECT display_name FROM users WHERE id = ${userId}`);
  const results = await applyChanges({ id: userId, display_name: u.display_name }, changes);
  return { results };
}
