import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';

import { isUuid, normalizeProfile } from '@pomokat/shared';
import { authFromRequest } from '@/lib/auth/current';
import { db } from '@/lib/db';
import { FILE_RESPONSE_CSP, mimeFromKey, readPhotoFile } from '@/lib/storage';

type Ctx = { params: Promise<{ userId: string }> };

const notFound = () => new NextResponse('Nicht gefunden', { status: 404 });

/**
 * Profilbild ausliefern. Öffentlich, solange das Profil nicht komplett privat ist;
 * sonst nur für den Nutzer selbst und Personen mit einer Freigabe.
 */
export async function GET(req: Request, ctx: Ctx) {
  const { userId } = await ctx.params;
  if (!isUuid(userId)) return notFound();
  const [u] = await db.execute<{ avatar_key: string | null; profile: unknown }>(sql`SELECT avatar_key, profile FROM users WHERE id = ${userId} AND disabled_at IS NULL`);
  if (!u?.avatar_key) return notFound();
  const isPublic = normalizeProfile(u.profile).mode === 'public';
  if (!isPublic) {
    const auth = await authFromRequest(req);
    const viewer = auth?.user.id;
    const ok = viewer === userId || (viewer && (await db.execute(sql`SELECT 1 FROM shares WHERE owner_id = ${userId} AND target_user_id = ${viewer} LIMIT 1`)).length > 0);
    if (!ok) return notFound();
  }
  const data = await readPhotoFile(u.avatar_key);
  if (!data) return notFound();
  return new NextResponse(Buffer.from(data), {
    headers: {
      'Content-Type': mimeFromKey(u.avatar_key),
      // Die URL enthält eine Versionskennung (?v=…), daher lange cachebar
      'Cache-Control': `${isPublic ? 'public' : 'private'}, max-age=86400`,
      'Content-Disposition': 'inline',
      'Content-Security-Policy': FILE_RESPONSE_CSP,
    },
  });
}
