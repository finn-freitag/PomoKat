import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { SESSION_COOKIE, getAuth } from '@/lib/auth/current';
import { sameOrigin } from '@/lib/auth/request';
import { revokeSession } from '@/lib/auth/sessions';
import { env } from '@/lib/env';

/** Abmelden (nur per POST vom eigenen Origin). */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new NextResponse('Ungültige Anfrage', { status: 403 });
  const a = await getAuth();
  if (a) await revokeSession(a.user.id, a.sessionId);
  (await cookies()).delete(SESSION_COOKIE);
  return NextResponse.redirect(new URL('/', env.baseUrl), 303);
}
