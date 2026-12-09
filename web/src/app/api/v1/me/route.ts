import { sql } from 'drizzle-orm';

import { resolveVisibility, sanitizeVisibility, type VisibilityOverride } from '@pomokat/shared';
import { json, readJson, withAuth } from '@/lib/api';
import { db } from '@/lib/db';
import { env } from '@/lib/env';

async function me(userId: string) {
  const [u] = await db.execute<{ id: string; username: string; display_name: string; email: string; default_visibility: VisibilityOverride; tile_source: string; custom_tile_url: string }>(
    sql`SELECT id, username, display_name, email, default_visibility, tile_source, custom_tile_url FROM users WHERE id = ${userId}`,
  );
  return { ...u, effective_visibility: resolveVisibility(u.default_visibility), profile_url: `${env.baseUrl}/${u.username}` };
}

/** Konto der App: Stammdaten und Konto-Sichtbarkeit. */
export const GET = withAuth(async (_req, auth) => json(await me(auth.user.id)));

export const PATCH = withAuth(async (req, auth) => {
  const body = await readJson<{ default_visibility?: unknown; display_name?: string }>(req);
  if (!body) return json({ error: 'Ungültige Daten' }, 400);
  if ('default_visibility' in body) {
    await db.execute(sql`UPDATE users SET default_visibility = ${JSON.stringify(sanitizeVisibility(body.default_visibility) ?? {})}::jsonb, updated_at = now() WHERE id = ${auth.user.id}`);
  }
  if (typeof body.display_name === 'string') {
    const n = body.display_name.trim();
    if (n.length >= 2 && n.length <= 80) await db.execute(sql`UPDATE users SET display_name = ${n}, updated_at = now() WHERE id = ${auth.user.id}`);
  }
  return json(await me(auth.user.id));
});
