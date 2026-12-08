import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { getDb } from '@/db/db';
import { listMeadows, listTreeSummaries } from '@/db/repo';
import { stemFormLabel } from '@/domain/constants';

/**
 * Export als GeoJSON (QGIS, Behörden, Förderanträge), CSV (Tabellenkalkulation)
 * und vollständige JSON-Datensicherung.
 */

async function shareText(filename: string, mime: string, content: string) {
  if (Platform.OS === 'web') {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return;
  }
  const f = new File(Paths.cache, filename);
  f.create({ overwrite: true });
  f.write(content);
  await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: filename });
}

const stamp = () => new Date().toISOString().slice(0, 10);

export async function exportGeoJSON() {
  const [trees, meadows] = await Promise.all([listTreeSummaries(), listMeadows()]);
  const features = [
    ...meadows
      .filter((m) => m.polygon.length >= 3)
      .map((m) => ({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [[...m.polygon, m.polygon[0]].map((p) => [p.lng, p.lat])] },
        properties: { kind: 'flaeche', id: m.id, name: m.name, baeume: m.tree_count, notizen: m.notes },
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
        },
      })),
  ];
  await shareText(`pomokat-${stamp()}.geojson`, 'application/geo+json', JSON.stringify({ type: 'FeatureCollection', features }, null, 2));
}

function csvCell(v: unknown) {
  if (v == null) return '';
  const s = String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function exportCSV() {
  const trees = await listTreeSummaries();
  const header = ['Baum-ID', 'Nummer', 'Fläche', 'Sorten', 'Bestimmung', 'Pflanzjahr', 'Stammform', 'Unterlage', 'Letzter Schnitt', 'Breite', 'Länge', 'Notizen'];
  const rows = trees.map((t) =>
    [t.short_id, t.label, t.meadow_name, t.varieties, t.worst_status, t.planting_year, stemFormLabel(t.stem_form), t.rootstock, t.last_cut, t.lat?.toFixed(7), t.lng?.toFixed(7), t.notes]
      .map(csvCell)
      .join(';'),
  );
  // BOM, damit Excel Umlaute korrekt erkennt
  await shareText(`pomokat-baeume-${stamp()}.csv`, 'text/csv', '﻿' + [header.join(';'), ...rows].join('\n'));
}

export async function exportBackup() {
  const db = await getDb();
  const tables = ['meadows', 'trees', 'varieties', 'grafts', 'logs', 'photos'];
  const data: Record<string, unknown[]> = {};
  for (const t of tables) data[t] = await db.getAllAsync(`SELECT * FROM ${t}`);
  await shareText(`pomokat-sicherung-${stamp()}.json`, 'application/json', JSON.stringify({ app: 'PomoKat', version: 1, exported_at: new Date().toISOString(), data }, null, 2));
}
