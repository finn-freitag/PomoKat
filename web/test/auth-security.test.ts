import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';

import { changeEmail, deleteAccountById, loginWithLimits, signup, syncConfiguredAdmin, verifyEmailToken } from '@/lib/accounts';
import { randomToken, sha256 } from '@/lib/auth/crypto';
import { resetRateLimits } from '@/lib/auth/rateLimit';
import { safeNext } from '@/lib/auth/redirect';
import { clientIpFrom, maskIp } from '@/lib/auth/request';
import { authenticateToken, createAppSession, createWebSession, listSessions, purgeExpiredEmailTokens, purgeExpiredSessions, refreshAppSession } from '@/lib/auth/sessions';
import { db, sqlClient } from '@/lib/db';
import { env } from '@/lib/env';
import { ch, makeUser, push, resetDb, share, uuid } from './helpers';

beforeEach(async () => {
  await resetDb();
  resetRateLimits();
});
afterEach(() => {
  env.adminEmail = '';
});
afterAll(() => sqlClient.end());

const input = { email: 'anna@example.test', username: 'anna', displayName: 'Anna Apfel', password: 'langes-passwort' };

async function emailToken(userId: string, email: string | null) {
  const token = randomToken();
  await db.execute(sql`INSERT INTO email_tokens (token_hash, user_id, purpose, email, expires_at) VALUES (${sha256(token)}, ${userId}, 'verify', ${email}, now() + interval '1 hour')`);
  return token;
}

describe('Client-IP hinter Reverse-Proxy', () => {
  const h = (xff: string) => new Headers({ 'x-forwarded-for': xff });
  it('nimmt den vom eigenen Proxy angehängten (rechten) Eintrag, nicht den vom Client gefälschten', () => {
    expect(clientIpFrom(h('6.6.6.6, 203.0.113.7'), 1)).toBe('203.0.113.7');
    expect(clientIpFrom(h('6.6.6.6, 203.0.113.7, 10.0.0.2'), 2)).toBe('203.0.113.7');
    expect(clientIpFrom(h('203.0.113.7'), 1)).toBe('203.0.113.7');
  });
  it('ohne Proxy (0 Hops) werden Header ignoriert', () => {
    expect(clientIpFrom(new Headers({ 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '1.2.3.4' }), 0)).toBe('0.0.0.0');
  });
  it('IP-Adressen werden für Sitzungen gekürzt (IPv4 /24, IPv6 /48)', () => {
    expect(maskIp('203.0.113.77')).toBe('203.0.113.0');
    expect(maskIp('::ffff:198.51.100.42')).toBe('198.51.100.0');
    expect(maskIp('2001:0db8:85a3:0001:0002:8a2e:0370:7334')).toBe('2001:db8:85a3::');
    expect(maskIp('2001:db8::1')).toBe('2001:db8:0::');
    expect(maskIp('::1')).toBe('::');
    expect(maskIp('0.0.0.0')).toBeNull();
    expect(maskIp(null)).toBeNull();
    expect(maskIp('ungueltig')).toBeNull();
  });
});

describe('Weiterleitung nach dem Login (Open Redirect)', () => {
  it.each([
    ['/app/trees', '/app/trees'],
    ['/app?x=1#a', '/app?x=1#a'],
    ['//evil.example', '/app'],
    ['/\\evil.example/login', '/app'],
    ['/\tevil.example', '/app'],
    ['https://evil.example/', '/app'],
    ['javascript:alert(1)', '/app'],
    ['', '/app'],
  ])('%s → %s', (n, out) => expect(safeNext(n)).toBe(out));
});

describe('Administrator-Rolle', () => {
  it('erstes Konto wird nicht mehr automatisch Admin', async () => {
    const r = await signup(input);
    expect(r.ok && r.value.role).toBe('user');
  });

  it('ADMIN_EMAIL wird erst mit bestätigter Adresse Admin', async () => {
    env.adminEmail = 'anna@example.test';
    const r = await signup(input);
    if (!r.ok) throw new Error(r.error);
    expect(r.value.role).toBe('user');
    expect(await verifyEmailToken(await emailToken(r.value.id, 'anna@example.test'))).toBe(true);
    const [u] = await db.execute<{ role: string }>(sql`SELECT role FROM users WHERE id = ${r.value.id}`);
    expect(u.role).toBe('admin');
  });

  it('beim Start: bestätigte ADMIN_EMAIL wird Admin, bestehende Admins bleiben Admin', async () => {
    const old = await makeUser('altadmin');
    await db.execute(sql`UPDATE users SET role = 'admin' WHERE id = ${old.id}`);
    const b = await makeUser('bernd');
    await db.execute(sql`UPDATE users SET email_verified_at = now() WHERE id = ${b.id}`);
    env.adminEmail = 'bernd@example.test';
    await syncConfiguredAdmin();
    const rows = await db.execute<{ username: string; role: string }>(sql`SELECT username, role FROM users ORDER BY username`);
    expect(rows).toEqual([
      { username: 'altadmin', role: 'admin' },
      { username: 'bernd', role: 'admin' },
    ]);
  });
});

describe('Login-Limits', () => {
  it('überlange Eingaben werden ohne Passwortprüfung abgewiesen', async () => {
    const r = await loginWithLimits('x'.repeat(10_000), 'y', '1.1.1.1');
    expect(r.ok).toBe(false);
  });

  it('Fehlversuche sperren nur Konto+IP; E-Mail und Username zählen gemeinsam', async () => {
    await signup(input);
    for (let i = 0; i < 4; i++) expect((await loginWithLimits('anna', 'falsch-falsch', '6.6.6.6')).ok).toBe(false);
    for (let i = 0; i < 4; i++) expect((await loginWithLimits('anna@example.test', 'falsch-falsch', '6.6.6.6')).ok).toBe(false);
    const blocked = await loginWithLimits('anna', 'langes-passwort', '6.6.6.6');
    expect(!blocked.ok && blocked.code).toBe('rate_limited');
    // Die echte Inhaberin von einer anderen IP kommt weiterhin hinein
    expect((await loginWithLimits('anna', 'langes-passwort', '9.9.9.9')).ok).toBe(true);
  });

  it('erfolgreiche Logins zählen nicht als Fehlversuch', async () => {
    await signup(input);
    for (let i = 0; i < 12; i++) expect((await loginWithLimits('anna', 'langes-passwort', '9.9.9.9')).ok).toBe(true);
  });
});

describe('E-Mail-Bestätigung ist an die Adresse gebunden', () => {
  it('Link für Adresse A bestätigt nach Wechsel nicht die Adresse B', async () => {
    const r = await signup(input);
    if (!r.ok) throw new Error();
    const tokenA = await emailToken(r.value.id, 'anna@example.test');
    // ohne SMTP wird sofort umgestellt
    expect((await changeEmail(r.value.id, 'langes-passwort', 'fremd@example.test')).ok).toBe(true);
    expect(await verifyEmailToken(tokenA)).toBe(false);
    const [u] = await db.execute<{ email: string; email_verified_at: string | null }>(sql`SELECT email, email_verified_at FROM users WHERE id = ${r.value.id}`);
    expect(u).toEqual({ email: 'fremd@example.test', email_verified_at: null });
  });

  it('ausstehende neue Adresse wird erst mit ihrem Link übernommen', async () => {
    const r = await signup(input);
    if (!r.ok) throw new Error();
    await db.execute(sql`UPDATE users SET pending_email = 'neu@example.test' WHERE id = ${r.value.id}`);
    const wrong = await emailToken(r.value.id, 'andere@example.test');
    expect(await verifyEmailToken(wrong)).toBe(false);
    const t = await emailToken(r.value.id, 'neu@example.test');
    expect(await verifyEmailToken(t)).toBe(true);
    const [u] = await db.execute<{ email: string; pending_email: string | null }>(sql`SELECT email, pending_email FROM users WHERE id = ${r.value.id}`);
    expect(u).toEqual({ email: 'neu@example.test', pending_email: null });
  });

  it('E-Mail-Änderung prüft die Länge', async () => {
    const r = await signup(input);
    if (!r.ok) throw new Error();
    expect((await changeEmail(r.value.id, 'langes-passwort', `${'a'.repeat(250)}@example.test`)).ok).toBe(false);
  });
});

describe('Sitzungen', () => {
  it('erneut verwendetes Refresh-Token beendet die Sitzung (Reuse Detection)', async () => {
    const u = await makeUser('anna');
    const t = await createAppSession({ userId: u.id });
    const n = (await refreshAppSession(t.refresh_token))!;
    expect(n).not.toBeNull();
    // Doppel-Anfrage direkt danach: abgelehnt, Sitzung bleibt
    expect(await refreshAppSession(t.refresh_token)).toBeNull();
    expect(await authenticateToken(n.access_token, 'app')).not.toBeNull();
    // Später erneut vorgelegt: Diebstahl → Sitzung weg
    await db.execute(sql`UPDATE sessions SET last_used_at = now() - interval '10 minutes' WHERE id = ${t.sessionId}`);
    expect(await refreshAppSession(t.refresh_token)).toBeNull();
    expect(await authenticateToken(n.access_token, 'app')).toBeNull();
    expect(await refreshAppSession(n.refresh_token)).toBeNull();
  });

  it('absolute Höchstdauer von Sitzungen', async () => {
    const u = await makeUser('anna');
    const w = await createWebSession({ userId: u.id, ip: '203.0.113.55' });
    const a = await createAppSession({ userId: u.id, ip: '2001:db8:abcd:1234::9' });
    const active = await listSessions(u.id);
    expect(active.map((s) => s.ip).sort()).toEqual(['2001:db8:abcd::', '203.0.113.0']);
    expect(await authenticateToken(w.token, 'web')).not.toBeNull();
    await db.execute(sql`UPDATE sessions SET created_at = now() - interval '181 days'`);
    expect(await authenticateToken(w.token, 'web')).toBeNull();
    expect(await refreshAppSession(a.refresh_token)).toBeNull();
    expect(await purgeExpiredSessions()).toBe(2);
    expect(await db.execute(sql`SELECT id FROM sessions`)).toHaveLength(0);
  });

  it('abgelaufene E-Mail-Tokens werden bei Bereinigung gelöscht', async () => {
    const u = await makeUser('anna');
    await emailToken(u.id, 'anna@example.test');
    await db.execute(sql`UPDATE email_tokens SET expires_at = now() - interval '1 minute'`);
    expect(await purgeExpiredEmailTokens()).toBe(1);
    expect(await db.execute(sql`SELECT token_hash FROM email_tokens`)).toHaveLength(0);
  });
});

describe('Kontolöschung (Art. 17 DSGVO)', () => {
  it('anonymisiert created_by und user_name in geteilten Einträgen anderer Konten', async () => {
    const anna = await makeUser('anna');
    const bernd = await makeUser('bernd');
    const t = uuid(), l = uuid();
    await push(anna, ch('trees', t, { short_id: 'abc23', label: '1' }));
    await share(anna, bernd, 'tree', t, 'edit');
    await push(bernd, ch('logs', l, { tree_id: t, type: 'kontrolle', date: '2026-05-01', notes: 'Alles ok' }));
    const [before] = await db.execute<{ created_by: string | null; user_name: string | null }>(sql`SELECT created_by, user_name FROM logs WHERE id = ${l}`);
    expect(before.created_by).toBe(bernd.id);
    expect(before.user_name).toBe(bernd.display_name);
    const del = await deleteAccountById(bernd.id);
    expect(del).not.toBeNull();
    const [after] = await db.execute<{ created_by: string | null; user_name: string | null; notes: string }>(sql`SELECT created_by, user_name, notes FROM logs WHERE id = ${l}`);
    expect(after).toEqual({ created_by: null, user_name: null, notes: 'Alles ok' });
  });
});

describe('Bearbeiter dürfen Sichtbarkeits-Schutz nicht umgehen', () => {
  const square = [
    { lat: 50, lng: 7 },
    { lat: 50, lng: 7.001 },
    { lat: 50.001, lng: 7.001 },
  ];
  it('meadow_id: null von Bearbeitern wird zurückgewiesen, Eigentümerin darf lösen', async () => {
    const anna = await makeUser('anna');
    const bernd = await makeUser('bernd');
    const m = uuid(), t = uuid();
    await push(anna, ch('meadows', m, { name: 'Wiese', polygon: square, visibility: { listed: false } }), ch('trees', t, { short_id: 'aaaaa', meadow_id: m }));
    await share(anna, bernd, 'meadow', m, 'edit');
    const [r] = await push(bernd, ch('trees', t, { meadow_id: null, label: '5' }));
    expect(r.status).toBe('ok');
    expect(r.fix?.meadow_id).toBe(m);
    const [row] = await db.execute<{ meadow_id: string | null; label: string }>(sql`SELECT meadow_id, label FROM trees WHERE id = ${t}`);
    expect(row).toEqual({ meadow_id: m, label: '5' });
    await push(anna, ch('trees', t, { meadow_id: null }));
    const [row2] = await db.execute<{ meadow_id: string | null }>(sql`SELECT meadow_id FROM trees WHERE id = ${t}`);
    expect(row2.meadow_id).toBeNull();
  });
});
