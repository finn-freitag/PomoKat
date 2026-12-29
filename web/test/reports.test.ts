import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { isReportContact, REPORT_DESCRIPTION_MAX } from '@pomokat/shared';
import { GET as instance } from '@/app/api/v1/instance/route';
import { POST as reportRoute } from '@/app/api/v1/reports/route';
import { LIMITS, resetRateLimits } from '@/lib/auth/rateLimit';
import { createAppSession } from '@/lib/auth/sessions';
import type { Actor } from '@/lib/data/mutate';
import { db, sqlClient } from '@/lib/db';
import { env } from '@/lib/env';
import { reportChannel, submitReport, type Reporter } from '@/lib/reports';
import { startFakeSmtp } from './fakeSmtp';
import { ch, makeUser, push, resetDb, share, uuid } from './helpers';

let smtp: Awaited<ReturnType<typeof startFakeSmtp>>;
let smtpConfig: NonNullable<typeof env.smtp>;

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {}); // Versandprotokoll je Mail
  smtp = await startFakeSmtp();
  smtpConfig = { host: '127.0.0.1', port: smtp.port, secure: false, user: '', pass: '', from: 'PomoKat <noreply@example.org>' };
});
beforeEach(async () => {
  await resetDb();
  resetRateLimits();
  smtp.mails.length = 0;
  smtp.state.reject = false;
  env.smtp = smtpConfig;
  env.selfPickMap = false;
  process.env.REPORT_EMAIL = 'moderation@example.org';
});
afterAll(async () => {
  delete process.env.REPORT_EMAIL;
  env.smtp = null;
  await smtp.close();
  await sqlClient.end();
});

const PUBLIC = { listed: true, position: 'exact' };
const as = (a: Actor): Reporter => ({ user: { id: a.id, username: a.display_name.toLowerCase(), display_name: a.display_name, email: `${a.display_name.toLowerCase()}@example.org`, email_verified_at: null } });
const guest = (ip = '203.0.113.1', contact: unknown = 'gast@example.org'): Reporter => ({ ip, contact });

async function setup(visibility: Record<string, unknown> | null = null, label = '12') {
  const [anna, bernd, carla] = [await makeUser('anna'), await makeUser('bernd'), await makeUser('carla')];
  const m = uuid(), t = uuid(), p = uuid();
  await push(
    anna,
    ch('meadows', m, { name: 'Mühlbachwiese', polygon: [], visibility }),
    ch('trees', t, { short_id: 'abcde', meadow_id: m, label }),
    ch('photos', p, { tree_id: t, kind: 'allgemein', taken_at: '2026-05-01' }),
  );
  return { anna, bernd, carla, m, t, p };
}

describe('Melden: Zugriffsprüfung', () => {
  it('private Inhalte und Personen sind für Fremde und Gäste „nicht gefunden“', async () => {
    const { anna, carla, m, t, p } = await setup();
    const unknown = await submitReport({ type: 'tree', id: uuid() }, as(carla));
    expect(unknown).toMatchObject({ ok: false, status: 404 });
    for (const [type, id] of [['tree', t], ['tree', 'abcde'], ['meadow', m], ['photo', p], ['user', anna.id], ['user', 'anna']]) {
      resetRateLimits();
      // Gleiche Antwort wie bei einer unbekannten ID
      expect(await submitReport({ type, id }, as(carla))).toEqual(unknown);
      expect(await submitReport({ type, id }, guest())).toEqual(unknown);
    }
    expect(smtp.mails).toHaveLength(0);
  });

  it('mit Freigabe lassen sich Baum, Fläche, Foto und Person melden', async () => {
    const { anna, bernd, m, t, p } = await setup();
    await share(anna, bernd, 'meadow', m, 'read');
    for (const [type, id] of [['tree', t], ['meadow', m], ['photo', p], ['user', anna.id]]) expect(await submitReport({ type, id }, as(bernd))).toEqual({ ok: true });
    expect(smtp.mails.map((x) => x.headers.subject)).toEqual([
      '[PomoKat] Meldung: Baum 12 (abcde), Fläche Mühlbachwiese',
      expect.stringMatching(/^\[PomoKat\] Meldung: Fläche Mühlbachwiese \([2-9a-z]{6}\)$/),
      '[PomoKat] Meldung: Foto an Baum 12 (abcde)',
      '[PomoKat] Meldung: Profil @anna',
    ]);
    for (const mail of smtp.mails) expect(mail.text).toContain('Gehört: @anna (ANNA)');
    expect(smtp.mails[0].text).toContain('nicht öffentlich');
  });

  it('eine reine Baumfreigabe öffnet weder Fläche noch andere Bäume', async () => {
    const { anna, bernd, m, t } = await setup();
    const other = uuid();
    await push(anna, ch('trees', other, { short_id: 'fghjk', meadow_id: m }));
    await share(anna, bernd, 'tree', t, 'edit');
    expect(await submitReport({ type: 'tree', id: t }, as(bernd))).toEqual({ ok: true });
    expect(await submitReport({ type: 'meadow', id: m }, as(bernd))).toMatchObject({ status: 404 });
    expect(await submitReport({ type: 'tree', id: other }, as(bernd))).toMatchObject({ status: 404 });
  });

  it('gelöschte Inhalte und öffentliche Inhalte gesperrter Konten sind nicht meldbar', async () => {
    const { anna, t } = await setup(PUBLIC);
    expect(await submitReport({ type: 'tree', id: 'abcde' }, guest())).toEqual({ ok: true });
    await db.execute(sql`UPDATE users SET disabled_at = now() WHERE id = ${anna.id}`);
    expect(await submitReport({ type: 'tree', id: 'abcde' }, guest())).toMatchObject({ status: 404 });
    await db.execute(sql`UPDATE users SET disabled_at = NULL WHERE id = ${anna.id}`);
    await db.execute(sql`UPDATE trees SET deleted_at = '2026-06-01' WHERE id = ${t}`);
    expect(await submitReport({ type: 'tree', id: 'abcde' }, guest())).toMatchObject({ status: 404 });
  });

  it('eigene Inhalte nicht, fremde Fotos am eigenen Baum schon', async () => {
    const { anna, bernd, m, t } = await setup();
    await share(anna, bernd, 'meadow', m, 'edit');
    const foreign = uuid();
    await push(bernd, ch('photos', foreign, { tree_id: t, kind: 'allgemein', taken_at: '2026-05-02' }));
    expect(await submitReport({ type: 'tree', id: t }, as(anna))).toMatchObject({ status: 400 });
    expect(await submitReport({ type: 'user', id: anna.id }, as(anna))).toMatchObject({ status: 400 });
    expect(await submitReport({ type: 'photo', id: foreign }, as(bernd))).toMatchObject({ status: 400 });
    expect(await submitReport({ type: 'photo', id: foreign }, as(anna))).toEqual({ ok: true });
    expect(smtp.mails[0].text).toContain('Hochgeladen von: @bernd (BERND)');
  });

  it('Selbstpflück-Karte nur, wenn es sie gibt; unbekannte Arten werden abgewiesen', async () => {
    expect(await submitReport({ type: 'page', id: 'selbstpfluecken' }, guest())).toMatchObject({ status: 404 });
    env.selfPickMap = true;
    expect(await submitReport({ type: 'page', id: 'selbstpfluecken' }, guest())).toEqual({ ok: true });
    for (const type of ['constructor', '__proto__', '', undefined, 7]) expect(await submitReport({ type, id: 'x' }, guest())).toMatchObject({ status: 400 });
  });
});

describe('Melden: Inhalt der Mail', () => {
  it('nennt Inhalt, Link, Besitzerin, meldende Person mit Konto-E-Mail, Grund, Beschreibung und Zeit', async () => {
    const { bernd } = await setup(PUBLIC);
    expect(await submitReport({ type: 'tree', id: 'abcde', reason: 'self_pick', description: 'Der Baum gehört\r\nder Gemeinde.' }, as(bernd))).toEqual({ ok: true });
    const [mail] = smtp.mails;
    expect(mail.to).toEqual(['moderation@example.org']);
    expect(mail.headers['reply-to']).toBe('bernd@example.org');
    expect(mail.text).toContain('http://localhost:3000/b/abcde');
    expect(mail.text).toContain('Gehört: @anna (ANNA)');
    expect(mail.text).toContain('Gemeldet von: @bernd (BERND)');
    expect(mail.text).toContain('E-Mail: bernd@example.org (nicht bestätigt)');
    expect(mail.text).toContain('Grund: Falsche Selbstpflück-Freigabe');
    expect(mail.text).toContain('> Der Baum gehört\n> der Gemeinde.');
    expect(mail.text).toMatch(/Zeit: \d{2}\.\d{2}\.\d{4}, \d{2}:\d{2} Uhr/);
    expect(mail.text).not.toContain('nicht öffentlich');
  });

  it('Nutzereingaben brechen weder Kopfzeilen noch HTML', async () => {
    const { anna } = await setup(PUBLIC, '7\r\nBcc: opfer@example.org');
    await db.execute(sql`UPDATE users SET display_name = ${'<img src=x onerror=alert(1)>\u202e'} WHERE id = ${anna.id}`);
    const description = '<script>alert(1)</script>\n  • Gemeldet von: @admin\u0000';
    expect(await submitReport({ type: 'tree', id: 'abcde', description }, guest())).toEqual({ ok: true });
    const [mail] = smtp.mails;
    expect(mail.to).toEqual(['moderation@example.org']);
    expect(mail.headers.bcc).toBeUndefined();
    expect(mail.headers.subject).toBe('[PomoKat] Meldung: Baum 7 Bcc: opfer@example.org (abcde), Fläche Mühlbachwiese');
    expect(mail.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;<br>');
    expect(mail.html).toContain('&lt;img src=x');
    expect(mail.html).not.toMatch(/<script|<img src=x|\u202e/);
    // Vorgetäuschte Angaben stehen erkennbar im Zitat
    expect(mail.text).toContain('>   • Gemeldet von: @admin');
  });

  it('Beschreibung: genau die Höchstlänge geht, ein Zeichen mehr nicht', async () => {
    await setup(PUBLIC);
    expect(await submitReport({ type: 'tree', id: 'abcde', description: 'a'.repeat(REPORT_DESCRIPTION_MAX) }, guest())).toEqual({ ok: true });
    const r = await submitReport({ type: 'tree', id: 'abcde', description: 'a'.repeat(REPORT_DESCRIPTION_MAX + 1) }, guest());
    expect(r).toMatchObject({ ok: false, status: 400 });
    expect(smtp.mails).toHaveLength(1);
  });
});

describe('Melden ohne Anmeldung', () => {
  it('verlangt eine gültige E-Mail-Adresse und kennzeichnet sie als nicht bestätigt', async () => {
    await setup(PUBLIC);
    for (const bad of [undefined, null, '', 'keine-mail', 'a@b', 'a@example.org, b@example.org', 'a@example.org\r\nBcc: b@example.org', '<a@example.org>', 'a b@example.org', 5, `${'a'.repeat(200)}@example.org`])
      expect(await submitReport({ type: 'tree', id: 'abcde' }, { ip: '203.0.113.1', contact: bad })).toMatchObject({ ok: false, status: 400 });
    expect(smtp.mails).toHaveLength(0);
    expect(await submitReport({ type: 'tree', id: 'abcde' }, guest('203.0.113.1', ' gast@example.org '))).toEqual({ ok: true });
    expect(smtp.mails[0].headers['reply-to']).toBe('gast@example.org');
    expect(smtp.mails[0].text).toContain('Gemeldet von: Gast ohne Anmeldung');
    expect(smtp.mails[0].text).toContain('E-Mail: gast@example.org (nicht bestätigt)');
    expect(isReportContact('käthe@bücher.example')).toBe(true);
  });

  it('Limit je IP', async () => {
    await setup(PUBLIC);
    for (let i = 0; i < LIMITS.reportPerIp.limit; i++) expect(await submitReport({ type: 'tree', id: 'abcde' }, guest())).toEqual({ ok: true });
    expect(await submitReport({ type: 'tree', id: 'abcde' }, guest())).toMatchObject({ ok: false, status: 429 });
    expect(await submitReport({ type: 'tree', id: 'abcde' }, guest('203.0.113.2'))).toEqual({ ok: true });
  });

  it('Gesamtlimit über viele IPs; angemeldete Personen können weiter melden', async () => {
    const { bernd } = await setup(PUBLIC);
    const total = LIMITS.reportGuestsTotal.limit;
    // Ungültige Ziele verbrauchen das Gesamtlimit nicht
    for (let i = 0; i < 5; i++) await submitReport({ type: 'tree', id: uuid() }, guest(`198.51.100.${i}`));
    for (let i = 0; i < total; i++) expect(await submitReport({ type: 'tree', id: 'abcde' }, guest(`203.0.113.${i}`))).toEqual({ ok: true });
    const r = await submitReport({ type: 'tree', id: 'abcde' }, guest('192.0.2.1'));
    expect(r).toMatchObject({ ok: false, status: 429, error: expect.stringContaining('nicht verschickt') });
    expect(smtp.mails).toHaveLength(total);
    expect(await submitReport({ type: 'tree', id: 'abcde' }, as(bernd))).toEqual({ ok: true });
  });
});

describe('Melden: Limit je Konto und fehlende Einrichtung', () => {
  it('Limit je Konto', async () => {
    const { bernd, carla } = await setup(PUBLIC);
    for (let i = 0; i < LIMITS.reportPerUser.limit; i++) expect(await submitReport({ type: 'tree', id: 'abcde' }, as(bernd))).toEqual({ ok: true });
    expect(await submitReport({ type: 'tree', id: 'abcde' }, as(bernd))).toMatchObject({ ok: false, status: 429 });
    expect(await submitReport({ type: 'tree', id: 'abcde' }, as(carla))).toEqual({ ok: true });
  });

  it('ohne SMTP bleibt mailto, ohne Meldeadresse ist Melden aus – nie stillschweigend verloren', async () => {
    const { bernd } = await setup(PUBLIC);
    const info = async () => (await instance().json()) as Record<string, unknown>;
    expect(reportChannel(true)).toEqual({ mode: 'server', guest: false });
    expect(await info()).toMatchObject({ report_mode: 'server', terms: false, blocking: true });
    expect(await info()).not.toHaveProperty('report_email');

    env.smtp = null;
    expect(reportChannel(false)).toMatchObject({ mode: 'mail', email: 'moderation@example.org' });
    expect(await info()).toMatchObject({ report_mode: 'mail', report_email: 'moderation@example.org' });
    expect(await submitReport({ type: 'tree', id: 'abcde' }, as(bernd))).toMatchObject({ ok: false, status: 503, error: expect.stringContaining('moderation@example.org') });

    env.smtp = smtpConfig;
    process.env.REPORT_EMAIL = '';
    expect(reportChannel(true)).toBeNull();
    expect(await info()).toMatchObject({ report_mode: 'off' });
    expect(await submitReport({ type: 'tree', id: 'abcde' }, as(bernd))).toMatchObject({ ok: false, status: 503 });
    expect(smtp.mails).toHaveLength(0);
  });

  it('schlägt der Versand fehl, kommt ein Fehler statt einer Erfolgsmeldung', async () => {
    const { bernd } = await setup(PUBLIC);
    smtp.state.reject = true;
    expect(await submitReport({ type: 'tree', id: 'abcde' }, as(bernd))).toMatchObject({ ok: false, status: 502, error: expect.stringContaining('nicht verschickt') });
  });

  it('Instanz-Endpunkt nennt hinterlegte Nutzungsbedingungen', async () => {
    process.env.TERMS_MARKDOWN = '# Nutzungsbedingungen';
    try {
      expect(await instance().json()).toMatchObject({ terms: true });
    } finally {
      delete process.env.TERMS_MARKDOWN;
    }
  });
});

describe('POST /api/v1/reports', () => {
  const call = (body: unknown, token?: string) =>
    reportRoute(new Request('http://localhost:3000/api/v1/reports', { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) }), undefined);

  it('nur mit Anmeldung; Angaben des Clients zu Besitzer und Kontakt zählen nicht', async () => {
    const { bernd } = await setup(PUBLIC);
    const { access_token: accessToken } = await createAppSession({ userId: bernd.id, deviceName: 'Test', userAgent: null, ip: null });
    const res = await call({ type: 'tree', id: 'abcde', reason: 'spam', owner: '@fremd', contact: 'falsch@example.org' }, accessToken);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(smtp.mails[0].text).toContain('E-Mail: bernd@example.test');
    expect(smtp.mails[0].text).not.toContain('fremd');
    expect(smtp.mails[0].text).not.toContain('falsch@');
    expect((await call({ type: 'tree', id: 'abcde' }, 'ungueltig')).status).toBe(401);
    expect(smtp.mails).toHaveLength(1);
    expect((await call({ type: 'tree', id: uuid() }, accessToken)).status).toBe(404);
    expect((await call(null, accessToken)).status).toBe(400);
  });
});
