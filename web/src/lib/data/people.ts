import 'server-only';

import { sql } from 'drizzle-orm';

import { isUuid, normalizeProfile, normalizeUsername } from '@pomokat/shared';
import type { Executor } from '../db';
import { treeVisibleSql } from './access';

export type VisiblePerson = { id: string; username: string; display_name: string; is_public: boolean };

/**
 * Person per ID oder Benutzername, sofern der Betrachter sie überhaupt kennen kann:
 * öffentliches Profil, Freigabe in eine der beiden Richtungen, ein Foto von ihr an
 * einem sichtbaren Baum oder bereits blockiert. Sonst null, damit niemand über
 * Melden oder Blockieren nach privaten Konten suchen kann.
 */
export async function findVisiblePerson(ex: Executor, idOrUsername: string, viewerId: string | null): Promise<VisiblePerson | null> {
  const key = isUuid(idOrUsername) ? sql`u.id = ${idOrUsername}` : sql`u.username = ${normalizeUsername(idOrUsername)}`;
  const known = viewerId
    ? sql`(u.id = ${viewerId}
        OR EXISTS (SELECT 1 FROM shares s WHERE (s.owner_id = u.id AND s.target_user_id = ${viewerId}) OR (s.owner_id = ${viewerId} AND s.target_user_id = u.id))
        OR EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = ${viewerId} AND b.blocked_id = u.id)
        OR EXISTS (SELECT 1 FROM photos p JOIN trees t ON t.id = p.tree_id WHERE p.created_by = u.id AND p.deleted_at IS NULL AND t.deleted_at IS NULL AND ${treeVisibleSql(viewerId)}))`
    : sql`false`;
  const [u] = await ex.execute<{ id: string; username: string; display_name: string; profile: unknown; active: boolean; known: boolean }>(
    sql`SELECT u.id, u.username, u.display_name, u.profile, u.disabled_at IS NULL AS active, ${known} AS known FROM users u WHERE ${key}`,
  );
  if (!u) return null;
  const isPublic = u.active && normalizeProfile(u.profile).mode === 'public';
  return isPublic || u.known ? { id: u.id, username: u.username, display_name: u.display_name, is_public: isPublic } : null;
}
