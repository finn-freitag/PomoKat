import 'server-only';

import { and, desc, eq, gt, isNull, lte, ne, or } from 'drizzle-orm';

import { db, type Executor } from '../db';
import { emailTokens, sessions, users, type UserRow } from '../db/schema';
import { randomToken, sha256 } from './crypto';
import { maskIp } from './request';

export const WEB_SESSION_DAYS = 30;
export const ACCESS_TOKEN_SECONDS = 60 * 60;
export const REFRESH_TOKEN_DAYS = 90;
/** Absolute Höchstdauer jeder Sitzung (auch bei ständiger Nutzung), danach neu anmelden. */
export const SESSION_MAX_DAYS = 180;
/** Erneute Verwendung des vorherigen Refresh-Tokens innerhalb dieser Zeit gilt als Doppel-Anfrage, nicht als Diebstahl. */
const REUSE_GRACE_MS = 60_000;

const DAY = 86400_000;
const maxAgeCutoff = (now: Date) => new Date(now.getTime() - SESSION_MAX_DAYS * DAY);

export type SessionUser = Pick<UserRow, 'id' | 'email' | 'username' | 'display_name' | 'role' | 'email_verified_at' | 'tile_source' | 'custom_tile_url'>;

export type AuthContext = { user: SessionUser; sessionId: string; kind: 'web' | 'app' };

const userCols = {
  id: users.id,
  email: users.email,
  username: users.username,
  display_name: users.display_name,
  role: users.role,
  email_verified_at: users.email_verified_at,
  tile_source: users.tile_source,
  custom_tile_url: users.custom_tile_url,
};

type Meta = { userId: string; deviceName?: string | null; userAgent?: string | null; ip?: string | null };

export async function createWebSession(meta: Meta, ex: Executor = db) {
  const token = randomToken();
  const expires = new Date(Date.now() + WEB_SESSION_DAYS * DAY);
  const [s] = await ex
    .insert(sessions)
    .values({
      user_id: meta.userId,
      kind: 'web',
      token_hash: sha256(token),
      device_name: meta.deviceName ?? null,
      user_agent: meta.userAgent?.slice(0, 300) ?? null,
      ip: maskIp(meta.ip),
      expires_at: expires,
    })
    .returning({ id: sessions.id });
  return { token, expires, sessionId: s.id };
}

export async function createAppSession(meta: Meta, ex: Executor = db) {
  const access = randomToken();
  const refresh = randomToken();
  const [s] = await ex
    .insert(sessions)
    .values({
      user_id: meta.userId,
      kind: 'app',
      token_hash: sha256(access),
      refresh_hash: sha256(refresh),
      device_name: meta.deviceName?.slice(0, 100) ?? null,
      user_agent: meta.userAgent?.slice(0, 300) ?? null,
      ip: maskIp(meta.ip),
      expires_at: new Date(Date.now() + ACCESS_TOKEN_SECONDS * 1000),
      refresh_expires_at: new Date(Date.now() + REFRESH_TOKEN_DAYS * DAY),
    })
    .returning({ id: sessions.id });
  return { access_token: access, refresh_token: refresh, expires_in: ACCESS_TOKEN_SECONDS, sessionId: s.id };
}

/** Prüft ein Token (Cookie oder Bearer). Verlängert Web-Sitzungen gleitend. */
export async function authenticateToken(token: string, kind: 'web' | 'app'): Promise<AuthContext | null> {
  if (!token || token.length > 200) return null;
  const now = new Date();
  const rows = await db
    .select({ s: { id: sessions.id, expires_at: sessions.expires_at, last_used_at: sessions.last_used_at, created_at: sessions.created_at }, u: userCols })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.user_id))
    .where(
      and(eq(sessions.token_hash, sha256(token)), eq(sessions.kind, kind), gt(sessions.expires_at, now), gt(sessions.created_at, maxAgeCutoff(now)), isNull(users.disabled_at)),
    )
    .limit(1);
  const r = rows[0];
  if (!r) return null;
  // Höchstens alle 5 Minuten schreiben
  if (now.getTime() - r.s.last_used_at.getTime() > 5 * 60_000) {
    const patch: { last_used_at: Date; expires_at?: Date } = { last_used_at: now };
    if (kind === 'web') {
      // Gleitend verlängern, aber nie über die absolute Höchstdauer hinaus
      const cap = r.s.created_at.getTime() + SESSION_MAX_DAYS * DAY;
      patch.expires_at = new Date(Math.min(now.getTime() + WEB_SESSION_DAYS * DAY, cap));
    }
    await db.update(sessions).set(patch).where(eq(sessions.id, r.s.id));
  }
  return { user: r.u, sessionId: r.s.id, kind };
}

/**
 * Refresh-Token einlösen: neues Access- und Refresh-Token (Rotation).
 * Wird ein bereits eingelöstes (vorheriges) Refresh-Token erneut vorgelegt,
 * hat es vermutlich jemand kopiert – die Sitzung wird dann beendet
 * (Reuse Detection; App und Angreifer müssen sich neu anmelden).
 */
export async function refreshAppSession(refreshToken: string, ip?: string | null) {
  if (!refreshToken || refreshToken.length > 200) return null;
  const now = new Date();
  const hash = sha256(refreshToken);
  const [row] = await db
    .select({ id: sessions.id, user_id: sessions.user_id, created_at: sessions.created_at })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.user_id))
    .where(and(eq(sessions.refresh_hash, hash), eq(sessions.kind, 'app'), gt(sessions.refresh_expires_at, now), gt(sessions.created_at, maxAgeCutoff(now)), isNull(users.disabled_at)))
    .limit(1);
  if (!row) {
    const [reused] = await db
      .select({ id: sessions.id, last_used_at: sessions.last_used_at })
      .from(sessions)
      .where(and(eq(sessions.prev_refresh_hash, hash), eq(sessions.kind, 'app')))
      .limit(1);
    if (reused && now.getTime() - reused.last_used_at.getTime() > REUSE_GRACE_MS) {
      console.warn('[PomoKat] Wiederverwendetes Refresh-Token – Sitzung beendet', reused.id);
      await db.delete(sessions).where(eq(sessions.id, reused.id));
    }
    return null;
  }
  const access = randomToken();
  const refresh = randomToken();
  const cap = row.created_at.getTime() + SESSION_MAX_DAYS * DAY;
  const [updated] = await db
    .update(sessions)
    .set({
      token_hash: sha256(access),
      refresh_hash: sha256(refresh),
      prev_refresh_hash: hash,
      expires_at: new Date(Math.min(now.getTime() + ACCESS_TOKEN_SECONDS * 1000, cap)),
      refresh_expires_at: new Date(Math.min(now.getTime() + REFRESH_TOKEN_DAYS * DAY, cap)),
      last_used_at: now,
      ...(maskIp(ip) ? { ip: maskIp(ip) } : {}),
    })
    // Nur wenn das Token noch aktuell ist (gleichzeitige Einlösung: nur eine gewinnt)
    .where(and(eq(sessions.id, row.id), eq(sessions.refresh_hash, hash)))
    .returning({ id: sessions.id });
  if (!updated) return null;
  return { access_token: access, refresh_token: refresh, expires_in: ACCESS_TOKEN_SECONDS, userId: row.user_id };
}

export async function revokeSession(userId: string, sessionId: string) {
  await db.delete(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.user_id, userId)));
}

export async function revokeAllSessions(userId: string, exceptSessionId?: string, ex: Executor = db) {
  await ex.delete(sessions).where(exceptSessionId ? and(eq(sessions.user_id, userId), ne(sessions.id, exceptSessionId)) : eq(sessions.user_id, userId));
}

export async function listSessions(userId: string) {
  const now = new Date();
  return db
    .select({
      id: sessions.id,
      kind: sessions.kind,
      device_name: sessions.device_name,
      user_agent: sessions.user_agent,
      ip: sessions.ip,
      created_at: sessions.created_at,
      last_used_at: sessions.last_used_at,
    })
    .from(sessions)
    .where(and(eq(sessions.user_id, userId), gt(sessions.created_at, maxAgeCutoff(now)), or(gt(sessions.expires_at, now), gt(sessions.refresh_expires_at, now))))
    .orderBy(desc(sessions.last_used_at));
}

/** Abgelaufene Sitzungen (inkl. gekürzter IP & User-Agent) endgültig löschen (Speicherbegrenzung). */
export async function purgeExpiredSessions(now = new Date()): Promise<number> {
  const cutoff = maxAgeCutoff(now);
  const deleted = await db
    .delete(sessions)
    .where(
      or(
        lte(sessions.created_at, cutoff),
        and(eq(sessions.kind, 'web'), lte(sessions.expires_at, now)),
        and(eq(sessions.kind, 'app'), lte(sessions.expires_at, now), or(isNull(sessions.refresh_expires_at), lte(sessions.refresh_expires_at, now))),
      ),
    )
    .returning({ id: sessions.id });
  return deleted.length;
}

/** Abgelaufene E-Mail-Bestätigungs- und Passwort-Reset-Tokens entfernen. */
export async function purgeExpiredEmailTokens(now = new Date()): Promise<number> {
  const deleted = await db.delete(emailTokens).where(lte(emailTokens.expires_at, now)).returning({ token_hash: emailTokens.token_hash });
  return deleted.length;
}
