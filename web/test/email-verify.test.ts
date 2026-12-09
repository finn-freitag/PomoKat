import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mailversand simulieren: SMTP „aktiv“, Mails werden nur gesammelt
const sent: { to: string; subject: string; link: string | null }[] = [];
vi.mock('@/lib/mail', () => ({
  mailEnabled: () => true,
  mailCtx: () => ({ instanceName: 'PomoKat', baseUrl: 'http://localhost:3000' }),
  sendMail: async (to: string, c: { subject: string; blocks: { type: string; url?: string }[] }) => {
    sent.push({ to, subject: c.subject, link: c.blocks.find((b) => b.type === 'button')?.url ?? null });
  },
}));

const { loginWithLimits, resendVerificationMail, signup, verifyEmailToken } = await import('@/lib/accounts');
const { resetRateLimits } = await import('@/lib/auth/rateLimit');
const { db, sqlClient } = await import('@/lib/db');
const { env } = await import('@/lib/env');
const { resetDb } = await import('./helpers');

const input = { email: 'berta@example.test', username: 'berta', displayName: 'Berta Birne', password: 'langes-passwort' };
const tokenOf = (link: string | null) => link?.split('/verify/')[1] ?? '';
const verifyLinks = () => sent.filter((m) => m.link?.includes('/verify/'));

beforeEach(async () => {
  await resetDb();
  resetRateLimits();
  sent.length = 0;
  env.requireEmailVerification = true;
});
afterEach(() => {
  env.requireEmailVerification = false;
});
afterAll(() => sqlClient.end());

describe('E-Mail-Bestätigung mit Pflicht-Bestätigung', () => {
  it('ohne Bestätigung keine Anmeldung, nach Bestätigung schon', async () => {
    const r = await signup(input);
    expect(r.ok).toBe(true);
    expect(verifyLinks()).toHaveLength(1);
    const denied = await loginWithLimits('berta', 'langes-passwort', '1.1.1.1');
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.code).toBe('unverified');
    expect(await verifyEmailToken(tokenOf(verifyLinks()[0].link))).toBe(true);
    expect((await loginWithLimits('berta', 'langes-passwort', '1.1.1.1')).ok).toBe(true);
  });

  it('erneut senden: neuer Link, alter verfällt', async () => {
    await signup(input);
    const first = tokenOf(verifyLinks()[0].link);
    await resendVerificationMail('BERTA@example.test');
    expect(verifyLinks()).toHaveLength(2);
    expect(await verifyEmailToken(first)).toBe(false);
    expect(await verifyEmailToken(tokenOf(verifyLinks()[1].link))).toBe(true);
  });

  it('erneut senden verrät nichts und schickt nichts an bestätigte oder unbekannte Konten', async () => {
    const r = await signup(input);
    if (!r.ok) throw new Error();
    sent.length = 0;
    await resendVerificationMail('niemand@example.test');
    expect(sent).toHaveLength(0);
    await db.execute(sql`UPDATE users SET email_verified_at = now() WHERE id = ${r.value.id}`);
    await resendVerificationMail('berta');
    expect(sent).toHaveLength(0);
  });

  it('erneut senden ist je Konto begrenzt', async () => {
    await signup(input);
    sent.length = 0;
    for (let i = 0; i < 8; i++) await resendVerificationMail('berta');
    expect(verifyLinks()).toHaveLength(5);
  });
});
