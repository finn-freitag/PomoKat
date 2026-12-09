import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { getDb } from '@/db/db';
import { exportGrafts, getMeadow, listMeadows, listTreeSummaries, meadowReportLogs } from '@/db/repo';
import { buildCSV, buildGeoJSON, buildGPX, buildGraftCSV, buildKML, buildMeadowReportCSV, exportStamp, polygonArea } from '@pomokat/shared';

/**
 * Export als GeoJSON (QGIS, Behörden, Förderanträge), CSV (je Baum oder je
 * Sorte am Baum), KML (Google Earth), GPX (GPS-Geräte), Maßnahmennachweis je
 * Fläche und vollständige JSON-Datensicherung. Enthalten sind alle Bäume, die
 * die App kennt (eigene und freigegebene).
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

export async function exportGeoJSON() {
  const [trees, meadows] = await Promise.all([listTreeSummaries(), listMeadows()]);
  // Gemeinsames Format mit dem Web-Export (inkl. Selbstpflücken)
  const geo = buildGeoJSON(
    trees.map((t) => ({ ...t, self_pick: t.pick_allowed })),
    meadows.map((m) => ({ id: m.id, name: m.name, polygon: m.polygon, tree_count: m.tree_count, notes: m.notes, self_pick: m.self_pick })),
  );
  await shareText(`pomokat-${exportStamp()}.geojson`, 'application/geo+json', JSON.stringify(geo, null, 2));
}

export async function exportCSV() {
  const trees = await listTreeSummaries();
  await shareText(`pomokat-baeume-${exportStamp()}.csv`, 'text/csv', buildCSV(trees.map((t) => ({ ...t, self_pick: t.pick_allowed }))));
}

async function exportTreesAndMeadows() {
  const [trees, meadows] = await Promise.all([listTreeSummaries(), listMeadows()]);
  return {
    trees: trees.map((t) => ({ ...t, self_pick: t.pick_allowed })),
    meadows: meadows.map((m) => ({ id: m.id, name: m.name, polygon: m.polygon, tree_count: m.tree_count, notes: m.notes, self_pick: m.self_pick })),
  };
}

export async function exportGraftCSV() {
  await shareText(`pomokat-sorten-${exportStamp()}.csv`, 'text/csv', buildGraftCSV(await exportGrafts()));
}

export async function exportKML() {
  const d = await exportTreesAndMeadows();
  await shareText(`pomokat-${exportStamp()}.kml`, 'application/vnd.google-earth.kml+xml', buildKML(d.trees, d.meadows));
}

export async function exportGPX() {
  const d = await exportTreesAndMeadows();
  await shareText(`pomokat-${exportStamp()}.gpx`, 'application/gpx+xml', buildGPX(d.trees));
}

/** Maßnahmennachweis einer Fläche für einen Zeitraum (CSV). */
export async function exportMeadowReport(meadowId: string, from: string | null, to: string | null) {
  const [m, meadows] = await Promise.all([getMeadow(meadowId), listMeadows()]);
  if (!m) return;
  const logs = await meadowReportLogs(meadowId, from, to);
  const treeCount = meadows.find((x) => x.id === meadowId)?.tree_count ?? null;
  const csv = buildMeadowReportCSV({ ...m, tree_count: treeCount, area_m2: m.polygon.length >= 3 ? polygonArea(m.polygon) : null }, logs, from, to);
  const slug = m.name.normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'flaeche';
  await shareText(`massnahmen-${slug}-${exportStamp()}.csv`, 'text/csv', csv);
}

export async function exportBackup() {
  const db = await getDb();
  const tables = ['meadows', 'trees', 'varieties', 'grafts', 'determinations', 'logs', 'photos', 'tasks'];
  const data: Record<string, unknown[]> = {};
  for (const t of tables) data[t] = await db.getAllAsync(`SELECT * FROM ${t}`);
  await shareText(`pomokat-sicherung-${exportStamp()}.json`, 'application/json', JSON.stringify({ app: 'PomoKat', version: 1, exported_at: new Date().toISOString(), data }, null, 2));
}
