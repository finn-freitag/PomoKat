import 'server-only';

import { and, count, eq, gt, sql } from 'drizzle-orm';

import { normalizeUsername, USERNAME_ERROR_TEXT, validateUsername } from '@pomokat/shared';
import { burnPasswordCheck, hashPassword, validatePassword, verifyPassword } from './auth/password';
import { randomToken, sha256 } from './auth/crypto';
import { revokeAllSessions } from './auth/sessions';
import { db, withWriteTx } from './db';
import { emailTokens, usernameRedirects, users, type UserRow } from './db/schema';
import { env } from './env';
import { changedEmailVerify, passwordChangedEmail, resetEmail, verifyEmail } from './email/messages';
import { mailCtx, mailEnabled, sendMail } from './mail';

export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string; field?: string };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (error: string, field?: string): Result<never> => ({ ok: false, error, field });

export function normalizeEmail(e: string) {
  return e.trim().toLowerCase();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Ist der Username frei (auch nicht als alter, reservierter Name)? */
export async function usernameAvailable(username: string, exceptUserId?: string): Promise<boolean> {
  const u = normalizeUsername(username);
  const [a] = await db.select({ id: users.id }).from(users).where(eq(users.username, u)).limit(1);
  if (a && a.id !== exceptUserId) return false;
  const [r] = await db.select({ user_id: usernameRedirects.user_id }).from(usernameRedirects).where(eq(usernameRedirects.old_username, u)).limit(1);
  if (r && r.user_id !== exceptUserId) return false;
  return true;
}

export type SignupInput = { email: string; username: string; displayName: string; password: string };

export async function signup(input: SignupInput): Promise<Result<UserRow>> {
  const email = normalizeEmail(input.email);
  const username = normalizeUsername(input.username);
  const displayName = input.displayName.trim();
  if (!EMAIL_RE.test(email) || email.length > 200) return fail('Bitte eine gültige E-Mail-Adresse angeben.', 'email');
  const uErr = validateUsername(username);
  if (uErr) return fail(USERNAME_ERROR_TEXT[uErr], 'username');
  if (displayName.length < 2 || displayName.length > 80) return fail('Bitte einen Anzeigenamen mit 2–80 Zeichen angeben.', 'displayName');
  const pErr = validatePassword(input.password);
  if (pErr) return fail(pErr, 'password');

  const password_hash = await hashPassword(input.password);
  try {
    const user = await withWriteTx(async (tx) => {
      const [byMail] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      if (byMail) throw new UserError('Für diese E-Mail-Adresse gibt es schon ein Konto.', 'email');
      const [byName] = await tx.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
      const [byOld] = await tx.select({ id: usernameRedirects.user_id }).from(usernameRedirects).where(eq(usernameRedirects.old_username, username)).limit(1);
      if (byName || byOld) throw new UserError('Dieser Username ist schon vergeben.', 'username');
      // Das erste Konto einer Instanz wird Administrator
      const [{ c }] = await tx.select({ c: count() }).from(users);
      const [u] = await tx
        .insert(users)
        .values({ email, username, display_name: displayName, password_hash, role: Number(c) === 0 ? 'admin' : 'user' })
        .returning();
      return u;
    });
    if (mailEnabled()) await sendVerificationMail(user).catch((e) => console.warn('[PomoKat] Bestätigungsmail fehlgeschlagen', e));
    return ok(user);
  } catch (e) {
    if (e instanceof UserError) return fail(e.message, e.field);
    throw e;
  }
}

class UserError extends Error {
  constructor(
    message: string,
    public field?: string,
  ) {
    super(message);
  }
}

/** Login mit E-Mail oder Username. */
export async function checkLogin(identifier: string, password: string): Promise<Result<UserRow>> {
  const id = identifier.trim().toLowerCase();
  if (!id || !password) return fail('Bitte E-Mail/Username und Passwort eingeben.');
  const [u] = await db
    .select()
    .from(users)
    .where(id.includes('@') ? eq(users.email, id) : eq(users.username, id))
    .limit(1);
  if (!u) {
    await burnPasswordCheck(password);
    return fail('E-Mail/Username oder Passwort ist falsch.');
  }
  if (!(await verifyPassword(u.password_hash, password))) return fail('E-Mail/Username oder Passwort ist falsch.');
  if (u.disabled_at) return fail('Dieses Konto ist gesperrt.');
  if (env.requireEmailVerification && mailEnabled() && !u.email_verified_at) return fail('Bitte bestätige zuerst deine E-Mail-Adresse (Link in der Willkommensmail).');
  return ok(u);
}

export async function getUserById(id: string) {
  const [u] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return u ?? null;
}

/** Username ändern: Der alte bleibt reserviert und leitet weiter. */
export async function changeUsername(userId: string, newName: string): Promise<Result> {
  const u = normalizeUsername(newName);
  const err = validateUsername(u);
  if (err) return fail(USERNAME_ERROR_TEXT[err], 'username');
  try {
    await withWriteTx(async (tx) => {
      const [me] = await tx.select({ username: users.username }).from(users).where(eq(users.id, userId)).limit(1);
      if (!me || me.username === u) return;
      const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.username, u)).limit(1);
      const [old] = await tx.select({ user_id: usernameRedirects.user_id }).from(usernameRedirects).where(eq(usernameRedirects.old_username, u)).limit(1);
      if (taken || (old && old.user_id !== userId)) throw new UserError('Dieser Username ist schon vergeben.', 'username');
      // Eigener alter Name wird wieder frei, wenn man zurückwechselt
      if (old) await tx.delete(usernameRedirects).where(eq(usernameRedirects.old_username, u));
      await tx.insert(usernameRedirects).values({ old_username: me.username, user_id: userId }).onConflictDoNothing();
      await tx.update(users).set({ username: u, updated_at: new Date() }).where(eq(users.id, userId));
    });
    return ok(undefined);
  } catch (e) {
    if (e instanceof UserError) return fail(e.message, e.field);
    throw e;
  }
}

export async function changePassword(userId: string, current: string, next: string, keepSessionId?: string): Promise<Result> {
  const u = await getUserById(userId);
  if (!u) return fail('Konto nicht gefunden.');
  if (!(await verifyPassword(u.password_hash, current))) return fail('Das aktuelle Passwort ist falsch.', 'current');
  const err = validatePassword(next);
  if (err) return fail(err, 'password');
  await db.update(users).set({ password_hash: await hashPassword(next), updated_at: new Date() }).where(eq(users.id, userId));
  await revokeAllSessions(userId, keepSessionId);
  return ok(undefined);
}

export async function changeEmail(userId: string, password: string, email: string): Promise<Result> {
  const e = normalizeEmail(email);
  if (!EMAIL_RE.test(e)) return fail('Bitte eine gültige E-Mail-Adresse angeben.', 'email');
  const u = await getUserById(userId);
  if (!u || !(await verifyPassword(u.password_hash, password))) return fail('Das Passwort ist falsch.', 'password');
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, e)).limit(1);
  if (taken && taken.id !== userId) return fail('Diese E-Mail-Adresse wird bereits verwendet.', 'email');
  await db.update(users).set({ email: e, email_verified_at: null, updated_at: new Date() }).where(eq(users.id, userId));
  if (mailEnabled()) await sendVerificationMail({ ...u, email: e }, true).catch(() => {});
  return ok(undefined);
}

/** Konto löschen: alle Daten, Freigaben und Fotos werden entfernt (ON DELETE CASCADE). */
export async function deleteAccount(userId: string, password: string): Promise<Result<{ photoKeys: string[] }>> {
  const u = await getUserById(userId);
  if (!u || !(await verifyPassword(u.password_hash, password))) return fail('Das Passwort ist falsch.', 'password');
  const keys = await db.execute<{ file_key: string }>(sql`SELECT file_key FROM photos WHERE owner_id = ${userId} AND file_key IS NOT NULL`);
  await withWriteTx(async (tx) => {
    // Bäume anderer, die auf eigenen Flächen stehen, gibt es nicht (Bäume gehören dem Flächeneigentümer).
    await tx.delete(users).where(eq(users.id, userId));
  });
  // Profilbild liegt im selben Speicher und wird mit entfernt
  return ok({ photoKeys: [...keys.map((r) => r.file_key), ...(u.avatar_key ? [u.avatar_key] : [])] });
}

// ───────────────────────── E-Mail-Tokens ─────────────────────────

async function createEmailToken(userId: string, purpose: 'verify' | 'reset', hours: number) {
  const token = randomToken();
  await db.insert(emailTokens).values({ token_hash: sha256(token), user_id: userId, purpose, expires_at: new Date(Date.now() + hours * 3600_000) });
  return token;
}

export async function sendVerificationMail(u: Pick<UserRow, 'id' | 'email' | 'display_name' | 'username'>, changed = false) {
  const token = await createEmailToken(u.id, 'verify', 72);
  await sendMail(u.email, (changed ? changedEmailVerify : verifyEmail)(u, `${env.baseUrl}/verify/${token}`, mailCtx()));
}

export async function sendResetMail(identifier: string) {
  const id = identifier.trim().toLowerCase();
  const [u] = await db.select().from(users).where(id.includes('@') ? eq(users.email, id) : eq(users.username, id)).limit(1);
  if (!u || u.disabled_at) return; // keine Auskunft, ob ein Konto existiert
  const token = await createEmailToken(u.id, 'reset', 2);
  await sendMail(u.email, resetEmail(u, `${env.baseUrl}/reset/${token}`, mailCtx()));
}

async function consumeToken(token: string, purpose: 'verify' | 'reset') {
  const [t] = await db
    .delete(emailTokens)
    .where(and(eq(emailTokens.token_hash, sha256(token)), eq(emailTokens.purpose, purpose), gt(emailTokens.expires_at, new Date())))
    .returning({ user_id: emailTokens.user_id });
  return t?.user_id ?? null;
}

export async function verifyEmailToken(token: string): Promise<boolean> {
  const userId = await consumeToken(token, 'verify');
  if (!userId) return false;
  await db.update(users).set({ email_verified_at: new Date() }).where(eq(users.id, userId));
  return true;
}

export async function resetPasswordWithToken(token: string, password: string): Promise<Result> {
  const err = validatePassword(password);
  if (err) return fail(err, 'password');
  const userId = await consumeToken(token, 'reset');
  if (!userId) return fail('Der Link ist ungültig oder abgelaufen.');
  await db.update(users).set({ password_hash: await hashPassword(password), updated_at: new Date() }).where(eq(users.id, userId));
  await revokeAllSessions(userId);
  if (mailEnabled()) {
    const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (u) await sendMail(u.email, passwordChangedEmail(u, mailCtx())).catch((e) => console.warn('[PomoKat] Hinweis-Mail fehlgeschlagen', e));
  }
  return ok(undefined);
}
