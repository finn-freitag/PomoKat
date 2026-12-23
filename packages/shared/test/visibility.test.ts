import { describe, expect, it } from 'vitest';

import { DEFAULT_VISIBILITY } from '../src/constants';
import { DEFAULT_PROFILE, normalizeProfile } from '../src/profile';
import { publicMeadowShape, publicTreePosition, resolveSelfPick, resolveVisibility, sanitizeVisibility } from '../src/visibility';

describe('Sichtbarkeit', () => {
  it('ist standardmäßig privat', () => {
    expect(resolveVisibility().listed).toBe(false);
    expect(resolveVisibility(null, null, null)).toEqual(DEFAULT_VISIBILITY);
  });
  it('vererbt Konto → Fläche → Baum pro Schlüssel', () => {
    const v = resolveVisibility({ listed: true, photos: true }, { position: 'exact', photos: false }, { photos: true, yields: true });
    expect(v.listed).toBe(true);
    expect(v.position).toBe('exact');
    expect(v.photos).toBe(true);
    expect(v.yields).toBe(true);
  });
  it('alte v1-Objekte ohne Hauptschalter bleiben privat', () => {
    const v1 = { variety: true, taste: true, ripening: true, sponsorship: true, plantingYear: true };
    expect(resolveVisibility(null, v1).listed).toBe(false);
  });
  it('bereinigt unsichere Eingaben', () => {
    expect(sanitizeVisibility({ listed: 'ja', position: 'irgendwo', photos: true, hack: 1 })).toEqual({ photos: true });
    expect(sanitizeVisibility('x')).toBeNull();
  });
});

describe('Selbstpflücken', () => {
  it('Standard aus, Baum erbt von der Fläche', () => {
    expect(resolveSelfPick(0, null)).toBe(false);
    expect(resolveSelfPick(1, null)).toBe(true);
    expect(resolveSelfPick(undefined, undefined)).toBe(false);
  });
  it('Baum kann abweichen', () => {
    expect(resolveSelfPick(1, 0)).toBe(false);
    expect(resolveSelfPick(0, 1)).toBe(true);
  });
});

describe('Öffentliche Position', () => {
  const poly = [
    { lat: 50, lng: 7 },
    { lat: 50, lng: 7.002 },
    { lat: 50.002, lng: 7.002 },
    { lat: 50.002, lng: 7 },
  ];
  const tree = { lat: 50.0012345, lng: 7.0016789 };
  it('exakt', () => expect(publicTreePosition('exact', tree)).toEqual({ ...tree, approx: false }));
  it('ungefähr = gerundeter Flächenmittelpunkt (verrät die Fläche nicht genau)', () => {
    const off = poly.map((q) => ({ lat: q.lat + 0.0234, lng: q.lng + 0.0177 }));
    const p = publicTreePosition('approx', tree, off)!;
    expect(p).toEqual({ lat: 50.02, lng: 7.02, approx: true });
    // Gleich gerundet wie der öffentliche Mittelpunkt einer „ungefähren“ Fläche
    expect(publicMeadowShape('approx', off).center).toEqual({ lat: p.lat, lng: p.lng });
  });
  it('ungefähr ohne Fläche = gerundet', () => expect(publicTreePosition('approx', tree)).toEqual({ lat: 50, lng: 7, approx: true }));
  it('gar nicht', () => expect(publicTreePosition('hidden', tree, poly)).toBeNull());
  it('Fläche ungefähr zeigt keinen Umriss', () => {
    expect(publicMeadowShape('approx', poly).polygon).toBeNull();
    expect(publicMeadowShape('exact', poly).polygon).toHaveLength(4);
    expect(publicMeadowShape('hidden', poly).center).toBeNull();
  });
});

describe('Profil (Privacy by Default)', () => {
  it('neue und ungesetzte Profile sind standardmäßig komplett privat (hidden)', () => {
    expect(DEFAULT_PROFILE.mode).toBe('hidden');
    expect(normalizeProfile(null).mode).toBe('hidden');
    expect(normalizeProfile({}).mode).toBe('hidden');
    expect(normalizeProfile({ mode: 'public' }).mode).toBe('public');
  });
});
