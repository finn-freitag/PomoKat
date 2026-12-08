import 'server-only';

import { sql, type SQL } from 'drizzle-orm';

import type { AccessRole } from '@pomokat/shared';
import type { Executor } from '../db';

/**
 * Rechteprüfung: Eigentum oder Freigabe (Lesen/Bearbeiten).
 * Eine Flächenfreigabe gilt für alle Bäume darauf; Bäume können zusätzlich
 * einzeln freigegeben werden. Es gilt die stärkere Rolle.
 */

const rank = (r: AccessRole | null | undefined) => (r === 'owner' ? 3 : r === 'edit' ? 2 : r === 'read' ? 1 : 0);
export const maxRole = (a: AccessRole | null, b: AccessRole | null): AccessRole | null => (rank(a) >= rank(b) ? a : b);
export const canEdit = (r: AccessRole | null | undefined) => r === 'owner' || r === 'edit';
export const canRead = (r: AccessRole | null | undefined) => rank(r) > 0;

/** SQL-Bedingung: Baum (Alias t) ist für den Nutzer sichtbar. */
export function treeVisibleSql(userId: string, alias = 't'): SQL {
  const t = sql.raw(alias);
  return sql`(${t}.owner_id = ${userId}
    OR ${t}.id IN (SELECT scope_id FROM shares WHERE target_user_id = ${userId} AND scope = 'tree')
    OR ${t}.meadow_id IN (SELECT scope_id FROM shares WHERE target_user_id = ${userId} AND scope = 'meadow'))`;
}

/** SQL-Ausdruck: Rolle des Nutzers am Baum (Alias t). */
export function treeRoleSql(userId: string, alias = 't'): SQL {
  const t = sql.raw(alias);
  return sql`(CASE WHEN ${t}.owner_id = ${userId} THEN 'owner' ELSE
    (SELECT CASE WHEN bool_or(s.role = 'edit') THEN 'edit' WHEN count(*) > 0 THEN 'read' END FROM shares s
      WHERE s.target_user_id = ${userId} AND ((s.scope = 'tree' AND s.scope_id = ${t}.id) OR (s.scope = 'meadow' AND s.scope_id = ${t}.meadow_id))) END)`;
}

/** SQL-Bedingung: Fläche (Alias m) ist sichtbar (eigene oder freigegebene). */
export function meadowVisibleSql(userId: string, alias = 'm'): SQL {
  const m = sql.raw(alias);
  return sql`(${m}.owner_id = ${userId} OR ${m}.id IN (SELECT scope_id FROM shares WHERE target_user_id = ${userId} AND scope = 'meadow'))`;
}

export function meadowRoleSql(userId: string, alias = 'm'): SQL {
  const m = sql.raw(alias);
  return sql`(CASE WHEN ${m}.owner_id = ${userId} THEN 'owner' ELSE
    (SELECT s.role FROM shares s WHERE s.target_user_id = ${userId} AND s.scope = 'meadow' AND s.scope_id = ${m}.id LIMIT 1) END)`;
}

export async function meadowRole(ex: Executor, userId: string, meadowId: string): Promise<AccessRole | null> {
  const rows = await ex.execute<{ role: AccessRole | null }>(sql`SELECT ${meadowRoleSql(userId)} AS role FROM meadows m WHERE m.id = ${meadowId}`);
  return rows[0]?.role ?? null;
}

export async function treeRole(ex: Executor, userId: string, treeId: string): Promise<AccessRole | null> {
  const rows = await ex.execute<{ role: AccessRole | null }>(sql`SELECT ${treeRoleSql(userId)} AS role FROM trees t WHERE t.id = ${treeId}`);
  return rows[0]?.role ?? null;
}
