import 'server-only';

import { sql } from 'drizzle-orm';

import { isUuid, type BlockedUser } from '@pomokat/shared';
import { db, withWriteTx, type Executor } from '../db';
import { findVisiblePerson } from './people';

/**
 * Personen blockieren: Alle Freigaben der blockierten Person an mich entfallen, neue
 * lehnt createShare ab. Eigene Freigaben an diese Person bleiben unverändert. Beides
 * läuft in withWriteTx (globaler Lock), daher kann gleichzeitiges Freigeben und
 * Blockieren keine Freigabe übrig lassen.
 */

export async function listBlocks(userId: string): Promise<BlockedUser[]> {
  return db.execute<BlockedUser>(sql`
    SELECT u.id AS user_id, u.username, u.display_name, b.created_at FROM user_blocks b JOIN users u ON u.id = b.blocked_id
    WHERE b.blocker_id = ${userId} ORDER BY lower(u.display_name), u.username`) as unknown as Promise<BlockedUser[]>;
}

export async function hasBlocked(ex: Executor, blockerId: string, blockedId: string): Promise<boolean> {
  return (await ex.execute(sql`SELECT 1 FROM user_blocks WHERE blocker_id = ${blockerId} AND blocked_id = ${blockedId}`)).length > 0;
}

/** Anzahl eigener Freigaben an eine Person (Hinweis beim Blockieren). */
export async function countSharesTo(ex: Executor, ownerId: string, targetId: string): Promise<number> {
  if (!isUuid(targetId)) return 0;
  const [r] = await ex.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM shares WHERE owner_id = ${ownerId} AND target_user_id = ${targetId}`);
  return r.n;
}

export type BlockResult = { ok: true; removed_shares: number; own_shares: number } | { ok: false; status: 400 | 404; error: string };

/** Person per ID oder Benutzername blockieren (mehrfaches Blockieren ist unschädlich). */
export async function blockUser(userId: string, idOrUsername: unknown): Promise<BlockResult> {
  if (typeof idOrUsername !== 'string' || !idOrUsername.trim() || idOrUsername.length > 100) return { ok: false, status: 400, error: 'Ungültige Person.' };
  return withWriteTx(async (tx) => {
    const p = await findVisiblePerson(tx, idOrUsername.trim(), userId);
    if (!p) return { ok: false, status: 404, error: 'Person nicht gefunden.' } as const;
    if (p.id === userId) return { ok: false, status: 400, error: 'Du kannst dich nicht selbst blockieren.' } as const;
    await tx.execute(sql`INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (${userId}, ${p.id}) ON CONFLICT DO NOTHING`);
    const removed = await tx.execute(sql`DELETE FROM shares WHERE owner_id = ${p.id} AND target_user_id = ${userId} RETURNING id`);
    return { ok: true, removed_shares: removed.length, own_shares: await countSharesTo(tx, userId, p.id) } as const;
  });
}

/** Blockierung aufheben. Frühere Freigaben kommen dadurch nicht zurück. */
export async function unblockUser(userId: string, blockedId: string): Promise<boolean> {
  if (!isUuid(blockedId)) return false;
  return (await db.execute(sql`DELETE FROM user_blocks WHERE blocker_id = ${userId} AND blocked_id = ${blockedId} RETURNING blocked_id`)).length > 0;
}
