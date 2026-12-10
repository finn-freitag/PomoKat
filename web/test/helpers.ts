import { sql } from 'drizzle-orm';

import type { PushChange } from '@pomokat/shared';
import { db } from '@/lib/db';
import { runMigrations, seedBuiltinVarieties } from '@/lib/db/migrate';
import { applyChanges, type Actor } from '@/lib/data/mutate';
import { randomUUID } from 'node:crypto';

let migrated = false;

/** Leere Testdatenbank mit aktuellem Schema. Benötigt TEST_DATABASE_URL (Standard: lokale pomokat_test). */
export async function resetDb() {
  if (!migrated) {
    await runMigrations();
    migrated = true;
  }
  await db.execute(sql`TRUNCATE users, sessions, email_tokens, username_redirects, meadows, trees, grafts, determinations, logs, photos, tasks, shares, instance_settings CASCADE`);
  await db.execute(sql`TRUNCATE varieties CASCADE`);
  await seedBuiltinVarieties();
}

export async function makeUser(username: string): Promise<Actor> {
  const id = randomUUID();
  await db.execute(sql`INSERT INTO users (id, email, username, display_name, password_hash) VALUES (${id}, ${username + '@example.test'}, ${username}, ${username.toUpperCase()}, 'x')`);
  return { id, display_name: username.toUpperCase() };
}

export const ts = (n = 0) => new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString();

export function ch(table: PushChange['table'], id: string, fields: Record<string, unknown>): PushChange {
  return { table, id, fields: { created_at: ts(), updated_at: ts(), ...fields } };
}

export async function push(actor: Actor, ...changes: PushChange[]) {
  return applyChanges(actor, changes);
}

export async function share(owner: Actor, target: Actor, scope: 'meadow' | 'tree', scopeId: string, role: 'read' | 'edit') {
  await db.execute(sql`INSERT INTO shares (owner_id, target_user_id, scope, scope_id, role) VALUES (${owner.id}, ${target.id}, ${scope}, ${scopeId}, ${role})`);
}

export const uuid = () => randomUUID();
