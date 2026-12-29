import { describe, expect, it } from 'vitest';

import { isReportContact, REPORT_REASONS, reportMailtoHref, reportReasonLabel } from '../src';

const base = { instanceName: 'PomoKat', baseUrl: 'https://pomokat.example.org/', path: '/app/trees/1' };
const parts = (href: string) => {
  const [to, query] = href.slice('mailto:'.length).split('?');
  const q = Object.fromEntries(query.split('&').map((p) => p.split('=').map(decodeURIComponent)));
  return { to: decodeURIComponent(to), subject: q.subject as string, body: q.body as string };
};

describe('Melden', () => {
  it('Gründe haben eindeutige Werte und Beschriftungen', () => {
    expect(new Set(REPORT_REASONS.map((r) => r.value)).size).toBe(REPORT_REASONS.length);
    expect(reportReasonLabel('spam')).toBe('Spam');
    expect(reportReasonLabel('gibt-es-nicht')).toBeNull();
    expect(reportReasonLabel(null)).toBeNull();
  });

  it('Kontaktadresse: nur eine einzelne, unverfängliche Adresse', () => {
    for (const ok of ['anna@example.org', 'anna+garten@mail.example.org', "o'brien@example.org"]) expect(isReportContact(ok), ok).toBe(true);
    for (const bad of ['', 'anna', 'anna@example', 'a@example.org, b@example.org', 'a@example.org\r\nBcc: b@example.org', 'Anna <a@example.org>', `${'a'.repeat(200)}@example.org`]) {
      expect(isReportContact(bad), bad).toBe(false);
    }
  });

  it('mailto: übernimmt Bezeichnung, Grund und Beschreibung unverändert', () => {
    const m = parts(reportMailtoHref('moderation@example.org', { ...base, label: 'Dieser Baum von Anna', reason: 'spam', description: ' 100 % & mehr?\nZeile 2 ' })!);
    expect(m.to).toBe('moderation@example.org');
    expect(m.subject).toBe('[PomoKat] Inhalt melden: Dieser Baum von Anna');
    expect(m.body).toContain('Gemeldete Seite: https://pomokat.example.org/app/trees/1\n');
    expect(m.body).toContain('Grund: Spam\n\n100 % & mehr?\nZeile 2');
  });

  it('mailto: ohne Grund und Beschreibung mit Ausfüllhilfe, ohne gültige Adresse gar nicht', () => {
    expect(parts(reportMailtoHref('moderation@example.org', base)!).body).toContain('Grund der Meldung (z. B.');
    expect(reportMailtoHref('', base)).toBeNull();
    expect(reportMailtoHref('keine-adresse', base)).toBeNull();
  });
});
