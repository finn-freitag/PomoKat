import 'server-only';

import { and, eq, gt, sql } from 'drizzle-orm';

import { normalizeUsername, USERNAME_ERROR_TEXT, validateUsername } from '@pomokat/shared';
import { burnPasswordCheck, hashPassword, validatePassword, verifyPassword } from './auth/password';
import { randomToken, sha256 } from './auth/crypto';
import { LIMITS, rateCheck, rateLimit, rateRecord } from './auth/rateLimit';
import { revokeAllSessions } from './auth/sessions';
import { db, withWriteTx } from './db';
import { emailTokens, usernameRedirects, users, type UserRow } from './db/schema';
import { env } from './env';
import { accountExistsEmail, changedEmailVerify, emailChangeRequestedEmail, passwordChangedEmail, resetEmail, verifyEmail } from './email/messages';
import { getMailCtx, mailEnabled, sendMail } from './mail';

/**
 * code: 'rate_limited' = zu viele Versuche (HTTP 429);
 * 'check_mail' = neutrale Erfolgsmeldung anzeigen (keine Auskunft, ob ein Konto existiert).
 */
export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string; field?: string; code?: 'rate_limited' | 'check_mail' | 'unverified' };

export const UNVERIFIED_TEXT = 'Bitte bestätige zuerst deine E-Mail-Adresse (Link in der Willkommensmail).';

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (error: string, field?: string): Result<never> => ({ ok: false, error, field });

/** Längere Eingaben werden gar nicht erst verarbeitet (Speicher im Rate-Limiter, CPU für Argon2). */
export const MAX_IDENTIFIER = 200;
export const MAX_PASSWORD_INPUT = 200;

export const CHECK_MAIL_TEXT = 'Fast geschafft! Bitte bestätige deine E-Mail-Adresse über den Link in der Mail, die wir dir geschickt haben.';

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
  // Mit Pflicht-Bestätigung endet die Registrierung immer bei „Bitte Mail prüfen“ –
  // dann wird auch für bereits registrierte Adressen nichts verraten.
  const neutral = env.requireEmailVerification && mailEnabled();
  try {
    const user = await withWriteTx(async (tx) => {
      const [byMail] = await tx.select().from(users).where(eq(users.email, email)).limit(1);
      if (byMail) {
        if (neutral) throw new ExistingAccount(byMail);
        // Ohne Bestätigungs-Mail lässt sich die Registrierung nicht neutral gestalten
        // (neue Konten werden sofort angemeldet); der Hinweis ist dann vertretbar.
        throw new UserError('Für diese E-Mail-Adresse gibt es schon ein Konto.', 'email');
      }
      const [byName] = await tx.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
      const [byOld] = await tx.select({ id: usernameRedirects.user_id }).from(usernameRedirects).where(eq(usernameRedirects.old_username, username)).limit(1);
      if (byName || byOld) throw new UserError('Dieser Benutzername ist schon vergeben.', 'username');
      // Admin wird man nicht mehr automatisch als erstes Konto, sondern nur über
      // ADMIN_EMAIL (nach bestätigter Adresse) oder per Admin-Werkzeug (make-admin).
      const [u] = await tx.insert(users).values({ email, username, display_name: displayName, password_hash, role: 'user' }).returning();
      return u;
    });
    if (mailEnabled()) await sendVerificationMail(user).catch((e) => console.warn('[PomoKat] Bestätigungsmail fehlgeschlagen:', (e as Error).message));
    return ok(user);
  } catch (e) {
    if (e instanceof ExistingAccount) {
      await sendMail(e.user.email, accountExistsEmail(e.user, await getMailCtx())).catch((err) => console.warn('[PomoKat] Hinweis-Mail fehlgeschlagen:', (err as Error).message));
      return { ok: false, error: CHECK_MAIL_TEXT, code: 'check_mail' };
    }
    if (e instanceof UserError) return fail(e.message, e.field);
    throw e;
  }
}

class ExistingAccount extends Error {
  constructor(public user: UserRow) {
    super('existing');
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
  if (!id || !password) return fail('Bitte E-Mail/Benutzername und Passwort eingeben.');
  if (id.length > MAX_IDENTIFIER || password.length > MAX_PASSWORD_INPUT) return fail('E-Mail/Benutzername oder Passwort ist falsch.');
  const u = await findLoginUser(id);
  if (!u) {
    await burnPasswordCheck(password);
    return fail('E-Mail/Benutzername oder Passwort ist falsch.');
  }
  return checkPasswordFor(u, password);
}

async function findLoginUser(id: string) {
  const [u] = await db
    .select()
    .from(users)
    .where(id.includes('@') ? eq(users.email, id) : eq(users.username, id))
    .limit(1);
  return u ?? null;
}

async function checkPasswordFor(u: UserRow, password: string): Promise<Result<UserRow>> {
  if (!(await verifyPassword(u.password_hash, password))) return fail('E-Mail/Benutzername oder Passwort ist falsch.');
  if (u.disabled_at) return fail('Dieses Konto ist gesperrt.');
  if (env.requireEmailVerification && mailEnabled() && !u.email_verified_at) return { ok: false, error: UNVERIFIED_TEXT, code: 'unverified' };
  return ok(u);
}

const tooMany = (sec: number): Result<never> => ({
  ok: false,
  error: `Zu viele Anmeldeversuche. Bitte in ${Math.max(1, Math.ceil(sec / 60))} Minuten erneut versuchen.`,
  code: 'rate_limited',
});

/**
 * Login mit Rate-Limits (Web und App):
 *  - je IP alle Versuche (Credential-Stuffing über viele Konten)
 *  - je Konto (nach Benutzer-ID, E-Mail und Username zählen gemeinsam) nur
 *    Fehlversuche: je Konto+IP knapp, je Konto insgesamt großzügiger. So kann
 *    ein Angreifer ein fremdes Konto nicht mit wenigen Versuchen aussperren.
 */
export async function loginWithLimits(identifier: string, password: string, ip: string): Promise<Result<UserRow>> {
  const id = identifier.trim().toLowerCase();
  if (!id || !password) return fail('Bitte E-Mail/Benutzername und Passwort eingeben.');
  // Vor dem Rate-Limit prüfen, damit keine riesigen Schlüssel im Speicher landen
  if (id.length > MAX_IDENTIFIER || password.length > MAX_PASSWORD_INPUT) return fail('E-Mail/Benutzername oder Passwort ist falsch.');
  const a = rateLimit(`login:ip:${ip}`, LIMITS.loginPerIp.limit, LIMITS.loginPerIp.windowMs);
  if (!a.ok) return tooMany(a.retryAfterSec);
  const u = await findLoginUser(id);
  const { limit, windowMs } = LIMITS.loginPerAccount;
  const total = LIMITS.loginPerAccountTotal;
  const keys = u ? [`login:acct:${u.id}:${ip}`, `login:acct:${u.id}`] : [`login:id:${id}:${ip}`, `login:id:${id}`];
  const b = rateCheck(keys[0], limit, windowMs);
  const c = rateCheck(keys[1], total.limit, total.windowMs);
  if (!b.ok || !c.ok) return tooMany(Math.max(b.retryAfterSec, c.retryAfterSec));
  let r: Result<UserRow>;
  if (!u) {
    await burnPasswordCheck(password);
    r = fail('E-Mail/Benutzername oder Passwort ist falsch.');
  } else r = await checkPasswordFor(u, password);
  if (!r.ok) {
    rateRecord(keys[0], windowMs);
    rateRecord(keys[1], total.windowMs);
  }
  return r;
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
      if (taken || (old && old.user_id !== userId)) throw new UserError('Dieser Benutzername ist schon vergeben.', 'username');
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

/**
 * E-Mail-Adresse ändern. Mit E-Mail-Versand wird die neue Adresse erst nach
 * Klick auf den Bestätigungslink übernommen; die bisherige Adresse erhält einen
 * Hinweis. Ohne E-Mail-Versand (keine Bestätigung möglich) sofort.
 */
export async function changeEmail(userId: string, password: string, email: string): Promise<Result<{ pending: boolean }>> {
  const e = normalizeEmail(email);
  if (!EMAIL_RE.test(e) || e.length > 200) return fail('Bitte eine gültige E-Mail-Adresse angeben.', 'email');
  if (password.length > MAX_PASSWORD_INPUT) return fail('Das Passwort ist falsch.', 'password');
  const u = await getUserById(userId);
  if (!u || !(await verifyPassword(u.password_hash, password))) return fail('Das Passwort ist falsch.', 'password');
  if (e === u.email) {
    await db.update(users).set({ pending_email: null }).where(eq(users.id, userId));
    await db.delete(emailTokens).where(and(eq(emailTokens.user_id, userId), eq(emailTokens.purpose, 'verify'), sql`${emailTokens.email} IS DISTINCT FROM ${e}`));
    return ok({ pending: false });
  }
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, e)).limit(1);
  if (taken && taken.id !== userId) return fail('Diese E-Mail-Adresse wird bereits verwendet.', 'email');
  // Offene Bestätigungslinks (z. B. für eine frühere Adresse) verfallen
  await db.delete(emailTokens).where(and(eq(emailTokens.user_id, userId), eq(emailTokens.purpose, 'verify')));
  if (!mailEnabled()) {
    await db.update(users).set({ email: e, pending_email: null, email_verified_at: null, updated_at: new Date() }).where(eq(users.id, userId));
    return ok({ pending: false });
  }
  const rl = rateLimit(`mail:user:${userId}`, LIMITS.mailPerUser.limit, LIMITS.mailPerUser.windowMs);
  if (!rl.ok) return { ok: false, error: 'Zu viele E-Mails angefordert. Bitte später erneut versuchen.', code: 'rate_limited' };
  await db.update(users).set({ pending_email: e, updated_at: new Date() }).where(eq(users.id, userId));
  await sendVerificationMail({ ...u, email: e }, true).catch((err) => console.warn('[PomoKat] Bestätigungsmail fehlgeschlagen:', (err as Error).message));
  await sendMail(u.email, emailChangeRequestedEmail(u, e, await getMailCtx())).catch((err) => console.warn('[PomoKat] Hinweis-Mail fehlgeschlagen:', (err as Error).message));
  return ok({ pending: true });
}

/**
 * Konto vollständig löschen (Art. 17 DSGVO): eigene Daten, Sitzungen, Tokens,
 * Freigaben und Fotos werden entfernt; Referenzen (created_by, user_name) in
 * fremden, geteilten Einträgen werden anonymisiert.
 */
export async function deleteAccountById(userId: string): Promise<{ photoKeys: string[] } | null> {
  const u = await getUserById(userId);
  if (!u) return null;
  const keys = await db.execute<{ file_key: string }>(sql`SELECT file_key FROM photos WHERE owner_id = ${userId} AND file_key IS NOT NULL`);
  await withWriteTx(async (tx) => {
    // Personenbezug in Beiträgen auf fremden (geteilten) Flächen/Bäumen entfernen
    await tx.execute(sql`UPDATE meadows SET created_by = NULL WHERE created_by = ${userId} AND owner_id <> ${userId}`);
    await tx.execute(sql`UPDATE trees SET created_by = NULL WHERE created_by = ${userId} AND owner_id <> ${userId}`);
    for (const table of ['grafts', 'determinations', 'logs', 'tasks', 'photos'] as const) {
      await tx.execute(
        sql`UPDATE ${sql.identifier(table)} SET created_by = NULL, user_name = NULL, server_seq = nextval('sync_seq') WHERE created_by = ${userId} AND owner_id <> ${userId}`,
      );
    }
    // Bäume anderer, die auf eigenen Flächen stehen, gibt es nicht (Bäume gehören dem Flächeneigentümer).
    await tx.delete(users).where(eq(users.id, userId));
  });
  // Profilbild liegt im selben Speicher und wird mit entfernt
  return { photoKeys: [...keys.map((r) => r.file_key), ...(u.avatar_key ? [u.avatar_key] : [])] };
}

/** Konto nach Passwortprüfung löschen. */
export async function deleteAccount(userId: string, password: string): Promise<Result<{ photoKeys: string[] }>> {
  const u = await getUserById(userId);
  if (!u || !(await verifyPassword(u.password_hash, password))) return fail('Das Passwort ist falsch.', 'password');
  const res = await deleteAccountById(userId);
  if (!res) return fail('Konto nicht gefunden.');
  return ok(res);
}

// ───────────────────────── E-Mail-Tokens ─────────────────────────

async function createEmailToken(userId: string, purpose: 'verify' | 'reset', hours: number, email: string) {
  const token = randomToken();
  await db.insert(emailTokens).values({ token_hash: sha256(token), user_id: userId, purpose, email, expires_at: new Date(Date.now() + hours * 3600_000) });
  return token;
}

export async function sendVerificationMail(u: Pick<UserRow, 'id' | 'email' | 'display_name' | 'username'>, changed = false) {
  const token = await createEmailToken(u.id, 'verify', 72, u.email);
  await sendMail(u.email, (changed ? changedEmailVerify : verifyEmail)(u, `${env.baseUrl}/verify/${token}`, await getMailCtx()));
}

/**
 * Bestätigungsmail erneut senden. Antwortet nach außen immer gleich (keine
 * Auskunft, ob ein Konto existiert); verschickt nur für bestehende, nicht
 * gesperrte Konten mit noch unbestätigter Adresse. Ältere offene Links verfallen.
 */
export async function resendVerificationMail(identifier: string) {
  const id = identifier.trim().toLowerCase();
  if (!id || id.length > MAX_IDENTIFIER) return;
  const [u] = await db.select().from(users).where(id.includes('@') ? eq(users.email, id) : eq(users.username, id)).limit(1);
  if (!u || u.disabled_at || u.email_verified_at) return;
  const rl = rateLimit(`mail:user:${u.id}`, LIMITS.mailPerUser.limit, LIMITS.mailPerUser.windowMs);
  if (!rl.ok) return;
  await db.delete(emailTokens).where(and(eq(emailTokens.user_id, u.id), eq(emailTokens.purpose, 'verify'), eq(emailTokens.email, u.email)));
  await sendVerificationMail(u);
}

export async function sendResetMail(identifier: string) {
  const id = identifier.trim().toLowerCase();
  if (!id || id.length > MAX_IDENTIFIER) return;
  const [u] = await db.select().from(users).where(id.includes('@') ? eq(users.email, id) : eq(users.username, id)).limit(1);
  if (!u || u.disabled_at) return; // keine Auskunft, ob ein Konto existiert
  const token = await createEmailToken(u.id, 'reset', 2, u.email);
  await sendMail(u.email, resetEmail(u, `${env.baseUrl}/reset/${token}`, await getMailCtx()));
}

async function consumeToken(token: string, purpose: 'verify' | 'reset') {
  if (!token || token.length > 200) return null;
  const [t] = await db
    .delete(emailTokens)
    .where(and(eq(emailTokens.token_hash, sha256(token)), eq(emailTokens.purpose, purpose), gt(emailTokens.expires_at, new Date())))
    .returning({ user_id: emailTokens.user_id, email: emailTokens.email });
  return t ?? null;
}

/**
 * Bestätigungslink: gilt nur für die Adresse, an die er geschickt wurde –
 * entweder die aktuelle Adresse oder die noch ausstehende neue Adresse
 * (die dann übernommen wird).
 */
export async function verifyEmailToken(token: string): Promise<boolean> {
  const t = await consumeToken(token, 'verify');
  if (!t) return false;
  const u = await getUserById(t.user_id);
  if (!u) return false;
  // Tokens aus der Zeit vor dieser Prüfung (ohne Adresse) gelten nur für die aktuelle Adresse ohne laufende Änderung
  const target = t.email ?? (u.pending_email ? null : u.email);
  if (!target) return false;
  if (target === u.email) {
    await db.update(users).set({ email_verified_at: new Date() }).where(eq(users.id, u.id));
  } else if (target === u.pending_email) {
    try {
      await db.update(users).set({ email: target, pending_email: null, email_verified_at: new Date(), updated_at: new Date() }).where(eq(users.id, u.id));
    } catch {
      return false; // Adresse inzwischen von einem anderen Konto belegt (Unique-Index)
    }
    // Alle übrigen Links (auch Passwort-Reset an die alte Adresse) verfallen
    await db.delete(emailTokens).where(eq(emailTokens.user_id, u.id));
  } else return false;
  await promoteConfiguredAdmin(u.id, u.username, target);
  return true;
}

/**
 * ADMIN_EMAIL: Das Konto mit genau dieser – bestätigten – Adresse wird Administrator.
 * (Ohne E-Mail-Versand lässt sich keine Adresse bestätigen; dann per Admin-Werkzeug.)
 */
async function promoteConfiguredAdmin(userId: string, username: string, verifiedEmail: string) {
  if (!env.adminEmail || verifiedEmail !== env.adminEmail) return;
  await db.update(users).set({ role: 'admin' }).where(eq(users.id, userId));
  console.log(`[PomoKat] @${username} ist jetzt Administrator (ADMIN_EMAIL).`);
}

/** Beim Start: Konto mit bestätigter ADMIN_EMAIL zum Administrator machen (falls die Variable später gesetzt wurde). */
export async function syncConfiguredAdmin() {
  if (!env.adminEmail) return;
  const rows = await db.execute<{ username: string }>(
    sql`UPDATE users SET role = 'admin' WHERE email = ${env.adminEmail} AND email_verified_at IS NOT NULL AND role <> 'admin' RETURNING username`,
  );
  for (const r of rows) console.log(`[PomoKat] @${r.username} ist jetzt Administrator (ADMIN_EMAIL).`);
}

export async function resetPasswordWithToken(token: string, password: string): Promise<Result> {
  const err = validatePassword(password);
  if (err) return fail(err, 'password');
  const t = await consumeToken(token, 'reset');
  if (!t) return fail('Der Link ist ungültig oder abgelaufen.');
  const userId = t.user_id;
  await db.update(users).set({ password_hash: await hashPassword(password), updated_at: new Date() }).where(eq(users.id, userId));
  await revokeAllSessions(userId);
  if (mailEnabled()) {
    const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (u) await sendMail(u.email, passwordChangedEmail(u, await getMailCtx())).catch((e) => console.warn('[PomoKat] Hinweis-Mail fehlgeschlagen:', (e as Error).message));
  }
  return ok(undefined);
}
