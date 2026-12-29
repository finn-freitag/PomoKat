import { describe, expect, it } from 'vitest';

import { reportMailtoHref } from '@pomokat/shared';
import { clientIpFrom, maskIp } from '@/lib/auth/request';
import { rateCheck, rateLimit, resetRateLimits } from '@/lib/auth/rateLimit';

describe('Datenschutz: IP-Kürzung (maskIp)', () => {
  it('kürzt IPv4 auf /24', () => {
    expect(maskIp('203.0.113.77')).toBe('203.0.113.0');
    expect(maskIp('10.20.30.40')).toBe('10.20.30.0');
  });

  it('kürzt IPv4-mapped IPv6 auf IPv4 /24', () => {
    expect(maskIp('::ffff:198.51.100.42')).toBe('198.51.100.0');
    expect(maskIp('::FFFF:192.0.2.9')).toBe('192.0.2.0');
  });

  it('kürzt IPv6 auf /48', () => {
    expect(maskIp('2001:0db8:85a3:0001:0002:8a2e:0370:7334')).toBe('2001:db8:85a3::');
    expect(maskIp('2001:db8::1')).toBe('2001:db8:0::');
    expect(maskIp('fe80::1%eth0')).toBe('fe80:0:0::');
    expect(maskIp('::1')).toBe('::');
  });

  it('speichert 0.0.0.0, leere und ungültige Werte nicht (null)', () => {
    expect(maskIp('0.0.0.0')).toBeNull();
    expect(maskIp('')).toBeNull();
    expect(maskIp(null)).toBeNull();
    expect(maskIp(undefined)).toBeNull();
    expect(maskIp('keine-ip')).toBeNull();
  });

  it('extrahiert Client-IP sauber bei Reverse-Proxy-Hops', () => {
    expect(clientIpFrom(new Headers({ 'x-forwarded-for': '6.6.6.6, 203.0.113.7' }), 1)).toBe('203.0.113.7');
    expect(clientIpFrom(new Headers({ 'x-forwarded-for': '6.6.6.6' }), 0)).toBe('0.0.0.0');
  });
});

describe('Datenschutz: Rate-Limiter', () => {
  it('begrenzt Anfragen im Zeitfenster und räumt abgelaufene Einträge auf', () => {
    resetRateLimits();
    expect(rateLimit('test:ip', 2, 1000).ok).toBe(true);
    expect(rateLimit('test:ip', 2, 1000).ok).toBe(true);
    expect(rateLimit('test:ip', 2, 1000).ok).toBe(false);
    expect(rateCheck('test:ip', 2, 1000).ok).toBe(false);
    // Fenster 0ms simuliert abgelaufene Einträge
    expect(rateCheck('test:ip', 2, 0).ok).toBe(true);
  });
});

describe('Inhalt melden (Art. 16 DSA)', () => {
  it('gibt null zurück, wenn REPORT_EMAIL leer oder ungültig ist', () => {
    expect(reportMailtoHref('', { instanceName: 'PomoKat', baseUrl: 'https://pk.example', path: '/b/abcde' })).toBeNull();
    expect(reportMailtoHref('   ', { instanceName: 'PomoKat', baseUrl: 'https://pk.example', path: '/b/abcde' })).toBeNull();
    expect(reportMailtoHref('keine-mail', { instanceName: 'PomoKat', baseUrl: 'https://pk.example', path: '/b/abcde' })).toBeNull();
  });

  it('erzeugt einen kodierten mailto:-Link mit voller Seiten-URL', () => {
    const href = reportMailtoHref('meldungen@pk.example', {
      instanceName: 'PomoKat',
      baseUrl: 'https://pk.example/',
      path: '/b/abcde',
      label: 'Baum abcde',
    });
    expect(href).not.toBeNull();
    expect(href!).toMatch(/^mailto:meldungen%40pk\.example\?subject=/);
    const decoded = decodeURIComponent(href!);
    expect(decoded).toContain('[PomoKat] Inhalt melden: Baum abcde');
    expect(decoded).toContain('Gemeldete Seite: https://pk.example/b/abcde');
    expect(decoded).toContain('Grund der Meldung');
  });

  it('übernimmt Grund und Beschreibung aus der App', () => {
    const href = reportMailtoHref('meldungen@pk.example', { instanceName: 'PomoKat', baseUrl: 'https://pk.example', path: '/w/abcdef', reason: 'spam', description: 'Werbung & mehr\nzweite Zeile' });
    const body = new URL(href!).searchParams.get('body')!;
    expect(body).toContain('Grund: Spam');
    expect(body).toContain('Werbung & mehr\nzweite Zeile');
  });
});
