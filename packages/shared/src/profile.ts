import type { ProfileMode } from './types';

/**
 * Profilseite /<username> aus Kacheln. Jede Kachel kann ein-/ausgeblendet,
 * sortiert und als öffentlich oder privat markiert werden. Private Kacheln
 * sehen nur der Nutzer selbst und Personen mit einer Freigabe.
 */
export type ProfileTileType = 'about' | 'stats' | 'map' | 'harvest' | 'trees' | 'varieties' | 'meadows' | 'selfpick';

export type ProfileTile = { type: ProfileTileType; enabled: boolean; public: boolean };

export type ProfileSettings = {
  mode: ProfileMode; // 'hidden' = Profil für Fremde komplett unsichtbar (404)
  about: string;
  tiles: ProfileTile[];
};

export const PROFILE_TILES: { type: ProfileTileType; label: string; hint: string; icon: string }[] = [
  { type: 'about', label: 'Über mich', hint: 'freier Text', icon: 'account-outline' },
  { type: 'stats', label: 'Kennzahlen', hint: 'Anzahl Bäume, Sorten, Flächen', icon: 'counter' },
  { type: 'map', label: 'Karte', hint: 'Flächen und Bäume auf dem Luftbild', icon: 'map-outline' },
  { type: 'harvest', label: 'Ernte-Statistik', hint: 'Bonitur und kg der letzten Jahre', icon: 'chart-bar' },
  { type: 'trees', label: 'Bäume', hint: 'einfache Liste', icon: 'tree-outline' },
  { type: 'varieties', label: 'Sorten', hint: 'mit Anzahl und Bestimmungsstatus', icon: 'food-apple-outline' },
  { type: 'meadows', label: 'Flächen', hint: 'Übersicht mit Größe', icon: 'vector-polygon' },
  { type: 'selfpick', label: 'Selbstpflücken', hint: 'Bäume, an denen gepflückt werden darf', icon: 'hand-heart-outline' },
];

export const DEFAULT_PROFILE: ProfileSettings = {
  mode: 'public',
  about: '',
  tiles: PROFILE_TILES.map((t) => ({ type: t.type, enabled: ['about', 'stats', 'map', 'varieties'].includes(t.type), public: false })),
};

/** Ergänzt fehlende Kacheln, entfernt unbekannte und Dubletten (z. B. nach Updates). */
export function normalizeProfile(input: unknown): ProfileSettings {
  const p = (input && typeof input === 'object' ? input : {}) as Partial<ProfileSettings>;
  const known = new Set(PROFILE_TILES.map((t) => t.type));
  const seen = new Set<string>();
  const tiles: ProfileTile[] = [];
  for (const t of Array.isArray(p.tiles) ? p.tiles : []) {
    if (!t || !known.has(t.type) || seen.has(t.type)) continue;
    seen.add(t.type);
    tiles.push({ type: t.type, enabled: !!t.enabled, public: !!t.public });
  }
  for (const d of DEFAULT_PROFILE.tiles) if (!seen.has(d.type)) tiles.push({ ...d });
  return {
    mode: p.mode === 'hidden' ? 'hidden' : 'public',
    about: typeof p.about === 'string' ? p.about.slice(0, 4000) : '',
    tiles,
  };
}
