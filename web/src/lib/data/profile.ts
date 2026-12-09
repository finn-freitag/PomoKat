import 'server-only';

import { sql } from 'drizzle-orm';

import { normalizeProfile, type ProfileSettings } from '@pomokat/shared';
import { db } from '../db';

export async function getProfileSettings(userId: string): Promise<ProfileSettings> {
  const [r] = await db.execute<{ profile: unknown }>(sql`SELECT profile FROM users WHERE id = ${userId}`);
  return normalizeProfile(r?.profile);
}

export async function saveProfileSettings(userId: string, input: unknown): Promise<ProfileSettings> {
  const p = normalizeProfile(input);
  await db.execute(sql`UPDATE users SET profile = ${JSON.stringify(p)}::jsonb, updated_at = now() WHERE id = ${userId}`);
  return p;
}
