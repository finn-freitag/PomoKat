import { stemFormLabel } from './constants';
import type { LatLng } from './geo';
import type { StemForm } from './types';

/**
 * Gemeinsame Exportformate für App und Web: GeoJSON (QGIS, Behörden,
 * Förderanträge) und CSV (Tabellenkalkulation, mit BOM für Excel).
 */

export type ExportTree = {
  id: string;
  short_id: string;
  label: string | null;
  meadow_name: string | null;
  varieties: string | null;
  worst_status: string | null;
  planting_year: number | null;
  stem_form: StemForm | null;
  rootstock: string | null;
  last_cut: string | null;
  lat: number | null;
  lng: number | null;
  position_source: string | null;
  gps_accuracy: number | null;
  notes: string | null;
  self_pick?: boolean;
};

export type ExportMeadow = { id: string; name: string; polygon: LatLng[]; tree_count: number; notes: string | null; self_pick?: number };

export function buildGeoJSON(trees: ExportTree[], meadows: ExportMeadow[]) {
  const features = [
    ...meadows
      .filter((m) => m.polygon.length >= 3)
      .map((m) => ({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [[...m.polygon, m.polygon[0]].map((p) => [p.lng, p.lat])] },
        properties: { kind: 'flaeche', id: m.id, name: m.name, baeume: m.tree_count, notizen: m.notes, selbstpfluecken: m.self_pick === 1 },
      })),
    ...trees
      .filter((t) => t.lat != null && t.lng != null)
      .map((t) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [t.lng, t.lat] },
        properties: {
          kind: 'baum',
          id: t.id,
          baum_id: t.short_id,
          nummer: t.label,
          flaeche: t.meadow_name,
          sorten: t.varieties,
          bestimmung: t.worst_status,
          pflanzjahr: t.planting_year,
          stammform: stemFormLabel(t.stem_form),
          unterlage: t.rootstock,
          letzter_schnitt: t.last_cut,
          position_quelle: t.position_source,
          gps_genauigkeit_m: t.gps_accuracy,
          selbstpfluecken: t.self_pick ?? false,
        },
      })),
  ];
  return { type: 'FeatureCollection', features };
}

export function csvCell(v: unknown) {
  if (v == null) return '';
  const s = String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildCSV(trees: ExportTree[]): string {
  const header = ['Baum-ID', 'Nummer', 'Fläche', 'Sorten', 'Bestimmung', 'Pflanzjahr', 'Stammform', 'Unterlage', 'Letzter Schnitt', 'Selbstpflücken', 'Breite', 'Länge', 'Notizen'];
  const rows = trees.map((t) =>
    [t.short_id, t.label, t.meadow_name, t.varieties, t.worst_status, t.planting_year, stemFormLabel(t.stem_form), t.rootstock, t.last_cut, t.self_pick ? 'ja' : 'nein', t.lat?.toFixed(7), t.lng?.toFixed(7), t.notes]
      .map(csvCell)
      .join(';'),
  );
  // BOM, damit Excel Umlaute korrekt erkennt
  return '﻿' + [header.join(';'), ...rows].join('\n');
}

export const exportStamp = (d = new Date()) => d.toISOString().slice(0, 10);
