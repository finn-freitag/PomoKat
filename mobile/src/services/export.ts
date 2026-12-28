import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { getDb } from '@/db/db';
import { exportGrafts, getMeadow, listMeadows, listTreeSummaries, meadowReportLogs } from '@/db/repo';
import {
  buildBackupZip,
  buildCSV,
  buildGeoJSON,
  buildGPX,
  buildGraftCSV,
  buildKML,
  buildMeadowReportCSV,
  exportStamp,
  polygonArea,
  type BackupPhotoBinary,
} from '@pomokat/shared';

/**
 * Export als GeoJSON (QGIS, Behörden, Förderanträge), CSV (je Baum oder je
 * Sorte am Baum), KML (Google Earth), GPX (GPS-Geräte), Maßnahmennachweis je
 * Fläche, JSON-Datensicherung sowie Komplett-Backup als ZIP inklusive Fotos.
 * Enthalten sind alle Bäume, die die App kennt (eigene und freigegebene).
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
  await f.write(content);
  await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: filename });
}

async function shareBytes(filename: string, mime: string, bytes: Uint8Array) {
  if (Platform.OS === 'web') {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return;
  }
  const f = new File(Paths.cache, filename);
  f.create({ overwrite: true });
  await f.write(bytes);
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

async function collectBackupTables(): Promise<Record<string, Record<string, unknown>[]>> {
  const db = await getDb();
  const tables = ['meadows', 'trees', 'varieties', 'grafts', 'determinations', 'logs', 'photos', 'tasks'];
  const data: Record<string, Record<string, unknown>[]> = {};
  for (const t of tables) data[t] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${t}`);
  return data;
}

export async function exportBackup() {
  const data = await collectBackupTables();
  await shareText(
    `pomokat-sicherung-${exportStamp()}.json`,
    'application/json',
    JSON.stringify({ app: 'PomoKat', version: 2, exported_at: new Date().toISOString(), data }, null, 2),
  );
}

/** Komplett-Backup als ZIP-Archiv inklusive aller lokal vorhandenen Fotodateien. */
export async function exportZipBackup(): Promise<{ photoCount: number }> {
  const data = await collectBackupTables();
  const photoFiles: BackupPhotoBinary[] = [];

  if (Platform.OS !== 'web') {
    for (const row of data.photos ?? []) {
      if (row.deleted_at != null) continue;
      const id = typeof row.id === 'string' ? row.id : '';
      const uri = typeof row.uri === 'string' ? row.uri : '';
      if (!id || !uri) continue;
      try {
        const f = new File(uri);
        if (!f.exists || (f.size ?? 0) === 0) continue;
        const bytes = await f.bytes();
        if (bytes.length > 0) {
          photoFiles.push({ id, ext: f.extension || '.jpg', bytes });
        }
      } catch (e) {
        console.warn('[Backup] Foto konnte nicht gelesen werden', uri, e);
      }
    }
  }

  const zipBytes = buildBackupZip(data, photoFiles, new Date().toISOString());
  await shareBytes(`pomokat-komplettsicherung-${exportStamp()}.zip`, 'application/zip', zipBytes);
  return { photoCount: photoFiles.length };
}
