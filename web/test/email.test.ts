import { describe, expect, it } from 'vitest';

import { LOGO_PNG_BASE64 } from '@/lib/email/logo';
import { adminEmail, passwordChangedEmail, resetEmail, verifyEmail } from '@/lib/email/messages';
import { markdownToEmailHtml, renderEmail } from '@/lib/email/template';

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
    expect(m.text).toContain('https://pk.example/verify/abc');
    expect(m.text).toContain('72 Stunden');
    expect(m.text).not.toMatch(/<(p|a|table|td)[ >]/);
  });

  it('Reset- und Hinweismail enthalten die richtigen Links', () => {
    expect(renderEmail(resetEmail(u, 'https://pk.example/reset/t', ctx), brand).html).toContain('/reset/t');
    expect(renderEmail(passwordChangedEmail(u, ctx), brand).html).toContain('https://pk.example/login');
  });

  it('Admin-Nachricht: Markdown mit Inline-Styles, Platzhalter, kein rohes HTML', () => {
    const m = renderEmail(adminEmail({ display_name: 'Bernd', username: 'bernd' }, { subject: 'Hallo {name}', body: '## Neu\n\n**Plaketten** für {username}: [hier](https://pk.example/app)\n\n<script>alert(1)</script>' }, ctx), brand);
    expect(m.subject).toBe('Hallo Bernd');
    expect(m.html).toMatch(/<h2 style="[^"]+">Neu<\/h2>/);
    expect(m.html).toContain('<strong>Plaketten</strong> für bernd');
    expect(m.html).toMatch(/<a style="[^"]+" href="https:\/\/pk\.example\/app">hier<\/a>/);
    expect(m.html).not.toContain('<script>');
    expect(m.text).toContain('**Plaketten** für bernd');
  });

  it('Markdown-Umwandlung behält Attribute', () => {
    expect(markdownToEmailHtml('- a\n- b')).toMatch(/^<ul style="[^"]+">\n<li style="[^"]+">a<\/li>/);
  });
});
