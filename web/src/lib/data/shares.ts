import 'server-only';

import { sql } from 'drizzle-orm';

import { isUuid, normalizeUsername, type ShareRole } from '@pomokat/shared';
import { db, withWriteTx } from '../db';
import { hasBlocked } from './blocks';

/**
 * Freigaben: Der Eigentümer gibt eine Fläche (gilt für alle Bäume darauf)
 * oder einen einzelnen Baum per Username zum Lesen oder Bearbeiten frei.
 * Die App erkennt geänderte Freigaben am access_hash beim Pull.
 */

export type ShareItem = {
  id: string;
  scope: 'meadow' | 'tree';
  scope_id: string;
  scope_name: string;
  role: ShareRole;
  owner_id: string;
  owner_username: string;
  owner_name: string;
  target_user_id: string;
  target_username: string;
  target_name: string;
  created_at: string;
};

const SELECT = sql`
  SELECT s.id, s.scope, s.scope_id, s.role, s.owner_id, s.target_user_id, s.created_at,
    o.username AS owner_username, o.display_name AS owner_name, u.username AS target_username, u.display_name AS target_name,
    CASE WHEN s.scope = 'meadow' THEN (SELECT name FROM meadows WHERE id = s.scope_id)
      ELSE (SELECT 'Baum ' || COALESCE(t.label, t.short_id) || COALESCE(' · ' || m.name, '') FROM trees t LEFT JOIN meadows m ON m.id = t.meadow_id WHERE t.id = s.scope_id) END AS scope_name
  FROM shares s JOIN users o ON o.id = s.owner_id JOIN users u ON u.id = s.target_user_id`;

export async function sharesGiven(ownerId: string): Promise<ShareItem[]> {
  return db.execute<ShareItem>(sql`${SELECT} WHERE s.owner_id = ${ownerId} ORDER BY scope_name, u.username`) as unknown as Promise<ShareItem[]>;
}

export async function sharesReceived(userId: string): Promise<ShareItem[]> {
  return db.execute<ShareItem>(sql`${SELECT} WHERE s.target_user_id = ${userId} ORDER BY o.username, scope_name`) as unknown as Promise<ShareItem[]>;
}

export type ShareResult = { ok: true; id: string } | { ok: false; error: string };

export async function createShare(ownerId: string, scope: string, scopeId: string, username: string, role: string): Promise<ShareResult> {
  if ((scope !== 'meadow' && scope !== 'tree') || !isUuid(scopeId)) return { ok: false, error: 'Ungültige Freigabe.' };
  if (role !== 'read' && role !== 'edit') return { ok: false, error: 'Ungültige Rolle.' };
  const uname = normalizeUsername(username.replace(/^@/, ''));
  return withWriteTx(async (tx) => {
    const own = await tx.execute(
      scope === 'meadow'
        ? sql`SELECT 1 FROM meadows WHERE id = ${scopeId} AND owner_id = ${ownerId} AND deleted_at IS NULL`
        : sql`SELECT 1 FROM trees WHERE id = ${scopeId} AND owner_id = ${ownerId} AND deleted_at IS NULL`,
    );
    if (!own.length) return { ok: false, error: 'Nur eigene Flächen und Bäume können freigegeben werden.' } as const;
    const [target] = await tx.execute<{ id: string }>(sql`SELECT id FROM users WHERE username = ${uname} AND disabled_at IS NULL`);
    if (!target) return { ok: false, error: `Kein Konto mit dem Benutzernamen „${uname}“ gefunden.` } as const;
    if (target.id === ownerId) return { ok: false, error: 'Du kannst nicht mit dir selbst teilen.' } as const;
    // Neutral formuliert: Wer blockiert wurde, soll es hier nicht erfahren
    if (await hasBlocked(tx, target.id, ownerId)) return { ok: false, error: 'Eine Freigabe an dieses Konto ist nicht möglich.' } as const;
    const [row] = await tx.execute<{ id: string }>(sql`
      INSERT INTO shares (owner_id, target_user_id, scope, scope_id, role) VALUES (${ownerId}, ${target.id}, ${scope}, ${scopeId}, ${role})
      ON CONFLICT (scope, scope_id, target_user_id) DO UPDATE SET role = EXCLUDED.role, updated_at = now()
      RETURNING id`);
    return { ok: true, id: row.id } as const;
  });
}

/** Rolle ändern. Legt nie eine Freigabe an: Eine durch Blockieren entfernte bleibt entfernt. */
export async function updateShare(ownerId: string, shareId: string, role: string): Promise<boolean> {
  if (!isUuid(shareId) || (role !== 'read' && role !== 'edit')) return false;
  const r = await db.execute(sql`UPDATE shares SET role = ${role}, updated_at = now() WHERE id = ${shareId} AND owner_id = ${ownerId}
    AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = shares.target_user_id AND b.blocked_id = shares.owner_id) RETURNING id`);
  return r.length > 0;
}

/** Eigentümer entzieht eine Freigabe – oder Empfänger verlässt sie. */
export async function deleteShare(userId: string, shareId: string): Promise<boolean> {
  if (!isUuid(shareId)) return false;
  const r = await db.execute(sql`DELETE FROM shares WHERE id = ${shareId} AND (owner_id = ${userId} OR target_user_id = ${userId}) RETURNING id`);
  return r.length > 0;
}
