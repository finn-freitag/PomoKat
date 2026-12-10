import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EmailContent } from '@/lib/email/template';

// Mailversand simulieren: SMTP „aktiv“, Mails werden nur gesammelt; Vorlage kommt echt aus der DB
const sent: { to: string; subject: string; content: EmailContent; link: string | null }[] = [];
vi.mock('@/lib/mail', () => ({
  mailEnabled: () => true,
  mailCtx: () => ({ instanceName: 'PomoKat', baseUrl: 'http://localhost:3000' }),
  getMailCtx: async () => {
    const { getEmailTemplateSettings } = await import('@/lib/email/settings');
    const { greeting, closing } = await getEmailTemplateSettings();
    return { instanceName: 'PomoKat', baseUrl: 'http://localhost:3000', greetingTemplate: greeting, closingTemplate: closing };
  },
  sendMail: async (to: string, c: EmailContent) => {
    const btn = c.blocks.find((b) => b.type === 'button');
    sent.push({ to, subject: c.subject, content: c, link: btn && btn.type === 'button' ? btn.url : null });
  },
}));

const { loginWithLimits, resendVerificationMail, signup, verifyEmailToken } = await import('@/lib/accounts');
const { resetRateLimits } = await import('@/lib/auth/rateLimit');
const { db, sqlClient } = await import('@/lib/db');
const { DEFAULT_EMAIL_CLOSING, DEFAULT_EMAIL_GREETING, getEmailTemplateSettings, saveEmailTemplateSettings } = await import('@/lib/email/settings');
const { renderEmail } = await import('@/lib/email/template');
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

describe('E-Mail-Vorlage (DB-Einstellungen)', () => {
  it('liefert Standardwerte ohne DB-Einträge, speichert und lädt eigene Texte inkl. Leerstring', async () => {
    expect(await getEmailTemplateSettings()).toEqual({
      greeting: DEFAULT_EMAIL_GREETING,
      closing: DEFAULT_EMAIL_CLOSING,
    });

    const saved = await saveEmailTemplateSettings({
      greeting: '\r\nServus **{name}** (@{username}),\r\n\r\n',
      closing: '\nBis bald auf der Wiese!\r\n_{instance}_\n',
    });
    expect(saved).toEqual({
      greeting: 'Servus **{name}** (@{username}),',
      closing: 'Bis bald auf der Wiese!\n_{instance}_',
    });
    expect(await getEmailTemplateSettings()).toEqual(saved);

    // Automatische Bestätigungsmail übernimmt die gespeicherte Vorlage mit Platzhaltern und Markdown
    const r = await signup(input);
    expect(r.ok).toBe(true);
    expect(sent).toHaveLength(1);
    const rendered = renderEmail(sent[0].content, { instanceName: 'PomoKat', baseUrl: 'http://localhost:3000', logoSrc: 'cid:logo@pomokat' });
    expect(rendered.html).toContain('Servus <strong>Berta Birne</strong> (@berta),');
    expect(rendered.html).toContain('Bis bald auf der Wiese!<br><em>PomoKat</em>');
    expect(rendered.text).toContain('Servus Berta Birne (@berta),');
    expect(rendered.text).toContain('Bis bald auf der Wiese!\nPomoKat');

    // Explizit leere Werte bleiben leer (kein Rückfall auf Standard)
    await saveEmailTemplateSettings({ greeting: '   ', closing: '' });
    expect(await getEmailTemplateSettings()).toEqual({ greeting: '', closing: '' });

    // Längenbegrenzung wird durchgesetzt
    await expect(saveEmailTemplateSettings({ greeting: 'x'.repeat(1001), closing: '' })).rejects.toThrow();
    await expect(saveEmailTemplateSettings({ greeting: '', closing: 'x'.repeat(1001) })).rejects.toThrow();
  });
});
