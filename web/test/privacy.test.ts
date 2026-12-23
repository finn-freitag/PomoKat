import { describe, expect, it } from 'vitest';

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
