import { File } from 'expo-file-system';
import * as Network from 'expo-network';
import { Platform } from 'react-native';

import { getDb } from '@/db/db';
import { getSettings, listPendingUploads } from '@/db/repo';
import { notifyChange } from '@/lib/store';
import { authHeader, hasTokens } from './cloudAuth';

/**
 * Upload-Warteschlange für Fotos.
 *
 * Fotos landen zuerst lokal. Ist ein Cloud-Konto verbunden und (je nach
 * Einstellung) WLAN verfügbar, wird die Datei hochgeladen – nachdem die
 * Foto-Zeile synchronisiert ist. Fehlgeschlagene Uploads bleiben in der
 * Warteschlange und werden beim nächsten Sync oder Netzwechsel wiederholt.
 */

export type QueueState = {
  pending: number;
  network: 'wifi' | 'cellular' | 'offline' | 'unknown';
  reason: 'no-cloud' | 'waiting-wifi' | 'offline' | 'uploading' | 'idle';
};

let running = false;

function networkKind(s: Network.NetworkState): QueueState['network'] {
  if (!s.isConnected) return 'offline';
  if (s.type === Network.NetworkStateType.WIFI || s.type === Network.NetworkStateType.ETHERNET) return 'wifi';
  if (s.type === Network.NetworkStateType.CELLULAR) return 'cellular';
  return 'unknown';
}

export async function getQueueState(): Promise<QueueState> {
  const [pending, settings, net, tokens] = await Promise.all([listPendingUploads(), getSettings(), Network.getNetworkStateAsync().catch(() => null), hasTokens()]);
  const network = net ? networkKind(net) : 'unknown';
  let reason: QueueState['reason'] = 'idle';
  if (pending.length) {
    if (!settings.cloudUrl || !settings.accountId || !tokens) reason = 'no-cloud';
    else if (network === 'offline') reason = 'offline';
    else if (settings.uploadWifiOnly && network !== 'wifi') reason = 'waiting-wifi';
    else reason = running ? 'uploading' : 'idle';
  }
  return { pending: pending.length, network, reason };
}

function mimeFor(uri: string) {
  const u = uri.toLowerCase();
  if (u.endsWith('.png')) return 'image/png';
  if (u.endsWith('.webp')) return 'image/webp';
  if (u.endsWith('.heic')) return 'image/heic';
  return 'image/jpeg';
}

/** Lädt ausstehende Fotos hoch (no-op ohne Cloud-Konto, offline oder ohne WLAN bei „nur WLAN“). */
export async function processUploadQueue(): Promise<void> {
  if (running || Platform.OS === 'web') return;
  const state = await getQueueState();
  if (state.reason !== 'idle' || state.pending === 0) return;
  running = true;
  try {
    const s = await getSettings();
    const db = await getDb();
    // Nur Fotos, deren Zeile schon in der Cloud ist (server_seq gesetzt)
    const photos = await db.getAllAsync<{ id: string; uri: string }>(
      `SELECT id, uri FROM photos WHERE upload_status = 'pending' AND uri <> '' AND server_seq IS NOT NULL AND deleted_at IS NULL ORDER BY taken_at`,
    );
    for (const p of photos) {
      const f = new File(p.uri);
      if (!f.exists) {
        await db.runAsync(`UPDATE photos SET upload_status = 'local_only' WHERE id = ?`, [p.id]);
        continue;
      }
      try {
        const res = await f.upload(`${s.cloudUrl}/api/v1/photos/${p.id}/file`, { httpMethod: 'PUT', headers: await authHeader(s.cloudUrl), mimeType: mimeFor(p.uri) });
        if (res.status >= 200 && res.status < 300) {
          await db.runAsync(`UPDATE photos SET upload_status = 'uploaded', remote_file = 1 WHERE id = ?`, [p.id]);
        } else if (res.status === 410 || res.status === 403 || res.status === 415 || res.status === 413) {
          // gelöscht, keine Berechtigung oder unbrauchbar: nicht endlos wiederholen
          await db.runAsync(`UPDATE photos SET upload_status = 'local_only' WHERE id = ?`, [p.id]);
        }
      } catch (e) {
        console.warn('[Upload]', e);
        break; // Netzproblem – später erneut
      }
    }
    notifyChange();
  } finally {
    running = false;
  }
}

/** Startet den Hintergrund-Watcher: bei Netzwechsel (z. B. WLAN erreicht) Warteschlange abarbeiten. */
export function startUploadWatcher(): () => void {
  processUploadQueue().catch(() => {});
  const sub = Network.addNetworkStateListener(() => {
    processUploadQueue().catch(() => {});
  });
  return () => sub.remove();
}
