import { describe, expect, it } from 'vitest';

import { LOGO_PNG_BASE64 } from '@/lib/email/logo';
import {
  accountExistsEmail,
  adminEmail,
  changedEmailVerify,
  emailChangeRequestedEmail,
  passwordChangedEmail,
  resetEmail,
  verifyEmail,
} from '@/lib/email/messages';
import { fillPlaceholders, markdownToEmailHtml, markdownToPlainText, renderEmail } from '@/lib/email/template';

const ctx = { instanceName: 'Obst & Co', baseUrl: 'https://pk.example' };
const brand = { ...ctx, logoSrc: 'cid:logo@pomokat' };
const u = { display_name: 'Anna <Apfel>', username: 'anna' };

describe('E-Mail-Vorlage', () => {
  it('Logo ist ein gültiges PNG', () => {
    expect(Buffer.from(LOGO_PNG_BASE64, 'base64').subarray(1, 4).toString()).toBe('PNG');
  });

  it('Bestätigungsmail: HTML mit Button, Logo per CID, Textfassung mit Link, alles escaped', () => {
    const m = renderEmail(verifyEmail(u, 'https://pk.example/verify/abc', ctx), brand);
    expect(m.subject).toContain('Obst & Co');
    expect(m.html).toContain('src="cid:logo@pomokat"');
    expect(m.html).toContain('href="https://pk.example/verify/abc"');
    expect(m.html).toContain('Anna &lt;Apfel&gt;');
    expect(m.html).toContain('Obst &amp; Co');
    expect(m.html).not.toContain('<Apfel>');
    expect(m.html).toContain('Viele Grüße<br>Obst &amp; Co');
    expect(m.text).toContain('Hallo Anna <Apfel>,');
    expect(m.text).toContain('Viele Grüße\nObst & Co');
    expect(m.text).toContain('https://pk.example/verify/abc');
    expect(m.text).toContain('72 Stunden');
    expect(m.text).not.toMatch(/<(p|a|table|td)[ >]/);
  });

  it('Reset- und Hinweismail enthalten die richtigen Links', () => {
    expect(renderEmail(resetEmail(u, 'https://pk.example/reset/t', ctx), brand).html).toContain('/reset/t');
    expect(renderEmail(passwordChangedEmail(u, ctx), brand).html).toContain('https://pk.example/login');
  });

  it('Admin-Nachricht: Markdown mit Inline-Styles, Platzhalter inkl. {instance}, kein rohes HTML', () => {
    const m = renderEmail(
      adminEmail(
        { display_name: 'Bernd', username: 'bernd' },
        {
          subject: 'Hallo {name} von {instance}',
          body: '## Neu bei {instance}\n\n**Plaketten** für {username}: [hier](https://pk.example/app)\n\n<script>alert(1)</script>',
        },
        ctx,
      ),
      brand,
    );
    expect(m.subject).toBe('Hallo Bernd von Obst & Co');
    expect(m.html).toMatch(/<h2 style="[^"]+">Neu bei Obst &amp; Co<\/h2>/);
    expect(m.html).toContain('<strong>Plaketten</strong> für bernd');
    expect(m.html).toMatch(/<a style="[^"]+" href="https:\/\/pk\.example\/app">hier<\/a>/);
    expect(m.html).not.toContain('<script>');
    expect(m.text).toContain('**Plaketten** für bernd');
  });

  it('Benutzerdefinierte Anrede & Grußformel mit Markdown und Platzhaltern gelten für automatische und manuelle Mails', () => {
    const customCtx = {
      ...ctx,
      greetingTemplate: 'Moin **{name}** (@{username}),\n_willkommen bei {instance}!_',
      closingTemplate: 'Herzliche **Grüße**\n[Unser Verein](https://pk.example/verein)\n_{instance}_',
    };
    const user = { display_name: 'Clara Birne', username: 'clara_b' };
    const emails = [
      verifyEmail(user, 'https://pk.example/verify/1', customCtx),
      changedEmailVerify(user, 'https://pk.example/verify/2', customCtx),
      emailChangeRequestedEmail(user, 'neu@example.test', customCtx),
      accountExistsEmail(user, customCtx),
      resetEmail(user, 'https://pk.example/reset/1', customCtx),
      passwordChangedEmail(user, customCtx),
      adminEmail(user, { subject: 'Info', body: 'Kurze Nachricht.' }, customCtx),
    ];

    for (const content of emails) {
      const m = renderEmail(content, brand);
      // HTML: Markdown gerendert, Platzhalter ersetzt, Inline-Styles vorhanden
      expect(m.html).toContain('Moin <strong>Clara Birne</strong> (@clara_b),<br><em>willkommen bei Obst &amp; Co!</em>');
      expect(m.html).toContain('Herzliche <strong>Grüße</strong><br>');
      expect(m.html).toMatch(/<a style="[^"]+" href="https:\/\/pk\.example\/verein">Unser Verein<\/a>/);
      expect(m.html).toContain('<em>Obst &amp; Co</em>');
      // Plain text: saubere Textfassung ohne HTML-Tags, Unterstrich in Username erhalten
      expect(m.text).toContain('Moin Clara Birne (@clara_b),\nwillkommen bei Obst & Co!');
      expect(m.text).toContain('Herzliche Grüße\nUnser Verein (https://pk.example/verein)\nObst & Co');
      expect(m.text).not.toContain('<strong>');
      expect(m.text).not.toContain('<em>');
    }
  });

  it('Escaped rohes HTML und blockiert unsichere Links in Anrede, Grußformel und Anzeigenamen', () => {
    const customCtx = {
      ...ctx,
      greetingTemplate: 'Hallo {name}! <script>alert(1)</script> [klick](javascript:alert(2))',
      closingTemplate: '<img src=x onerror=alert(3)>\nViele Grüße',
    };
    const xssUser = { display_name: '<b>Böse</b> <script>x()</script>', username: 'boese' };
    const m = renderEmail(verifyEmail(xssUser, 'https://pk.example/verify/x', customCtx), brand);
    expect(m.html).not.toContain('<script>');
    expect(m.html).not.toContain('<img src=x');
    expect(m.html).not.toContain('javascript:');
    expect(m.html).not.toContain('<b>Böse</b>');
    expect(m.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(m.html).toContain('&lt;b&gt;Böse&lt;/b&gt;');
    expect(m.html).toContain('&lt;img src=x onerror=alert(3)&gt;');
  });

  it('Leere oder nur aus Leerzeichen bestehende Anrede/Grußformel werden sauber weggelassen', () => {
    const emptyCtx = { ...ctx, greetingTemplate: '   \n\t  ', closingTemplate: '' };
    const m = renderEmail(passwordChangedEmail({ display_name: 'Bernd', username: 'bernd' }, emptyCtx), brand);
    expect(m.html).not.toContain('Hallo ');
    expect(m.html).not.toContain('Viele Grüße');
    expect(m.html).not.toContain('margin:24px 0 0');
    expect(m.text).not.toContain('Hallo ');
    expect(m.text).not.toContain('Viele Grüße');
    expect(m.text).not.toContain('\n\n\n');
  });

  it('fillPlaceholders ersetzt Platzhalter in einem Durchgang ohne Kaskadierung', () => {
    expect(
      fillPlaceholders('Hi {name} (@{username}) – {instance}', { display_name: '{instance} $&', username: 'u1' }, { instanceName: 'Streuobst' }),
    ).toBe('Hi {instance} $& (@u1) – Streuobst');
  });

  it('Markdown-Umwandlung behält Attribute und erzeugt saubere Textfassung', () => {
    expect(markdownToEmailHtml('- a\n- b')).toMatch(/^<ul style="[^"]+">\n<li style="[^"]+">a<\/li>/);
    expect(markdownToPlainText('**Hallo** _Welt_ (@anna_b) – [Link](https://pk.example/a_b)\n- Eins\n- Zwei')).toBe(
      'Hallo Welt (@anna_b) – Link (https://pk.example/a_b)\n\n  • Eins\n  • Zwei',
    );
  });
});
