import { describe, expect, it } from 'vitest';

import { normalizeUsername, validateUsername } from '../src/username';

describe('Username-Validierung', () => {
  it('akzeptiert gültige Namen und ignoriert Groß-/Kleinschreibung', () => {
    expect(validateUsername('obstwiese_mueller')).toBeNull();
    expect(validateUsername('Streuobst-Verein-42')).toBeNull();
    expect(normalizeUsername('  MaxM ')).toBe('maxm');
  });
  it('prüft die Länge (3–30)', () => {
    expect(validateUsername('ab')).toBe('length');
    expect(validateUsername('a'.repeat(31))).toBe('length');
    expect(validateUsername('abc')).toBeNull();
    expect(validateUsername('a'.repeat(30))).toBeNull();
  });
  it('verbietet Sonderzeichen, Umlaute und Leerzeichen', () => {
    expect(validateUsername('müller')).toBe('chars');
    expect(validateUsername('max mustermann')).toBe('chars');
    expect(validateUsername('max.m')).toBe('chars');
  });
  it('verbietet - oder _ am Rand', () => {
    expect(validateUsername('-max')).toBe('edge');
    expect(validateUsername('max_')).toBe('edge');
  });
  it('sperrt reservierte Routen', () => {
    for (const r of [
      'login', 'signup', 'api', 'b', 'app', 'admin', 'settings', 'dashboard', 'impressum', 'datenschutz', 'nutzungsbedingungen', 'Login',
      'funktionen', 'download', 'hilfe', 'selbsthosten', 'selbstpfluecken', 'mitmachen', 'faq', 'anleitung',
    ]) {
      expect(validateUsername(r)).not.toBeNull();
    }
    expect(validateUsername('ADMIN')).toBe('reserved');
  });
});
