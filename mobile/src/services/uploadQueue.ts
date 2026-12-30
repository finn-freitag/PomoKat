import { File } from 'expo-file-system';
import * as Network from 'expo-network';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { getDb } from '@/db/db';
import { getSettings, listPendingUploads } from '@/db/repo';
import { notifyChange, subscribeChanges } from '@/lib/store';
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
  reason: 'no-cloud' | 'waiting-wifi' | 'offline' | 'uploading' | 'storage-full' | 'idle';
  uploading: boolean;
  uploadedNow: number;
  totalNow: number;
};

let running = false;
/** Beim letzten Durchlauf war der Speicher in der Cloud voll (Status 507). */
let storageFull = false;
let liveProgress = { uploadedNow: 0, totalNow: 0 };
let liveState: QueueState = {
  pending: 0,
  network: 'unknown',
  reason: 'idle',
  uploading: false,
  uploadedNow: 0,
  totalNow: 0,
};

const listeners = new Set<(s: QueueState) => void>();

function publish(next: QueueState) {
  liveState = next;
  listeners.forEach((l) => l(liveState));
}

function networkKind(s: Network.NetworkState): QueueState['network'] {
  if (!s.isConnected) return 'offline';
  if (s.type === Network.NetworkStateType.WIFI || s.type === Network.NetworkStateType.ETHERNET) return 'wifi';
  if (s.type === Network.NetworkStateType.CELLULAR) return 'cellular';
  return 'unknown';
}

export async function getQueueState(): Promise<QueueState> {
  const [pending, settings, net, tokens] = await Promise.all([
    listPendingUploads().catch(() => []),
    getSettings().catch(() => null),
    Network.getNetworkStateAsync().catch(() => null),
    hasTokens().catch(() => false),
  ]);
  const network = net ? networkKind(net) : 'unknown';
  let reason: QueueState['reason'] = 'idle';
  if (running) {
    reason = 'uploading';
  } else if (pending.length) {
    if (!settings?.cloudUrl || !settings.accountId || !tokens) reason = 'no-cloud';
    else if (network === 'offline') reason = 'offline';
    else if (settings.uploadWifiOnly && network !== 'wifi') reason = 'waiting-wifi';
    else reason = storageFull ? 'storage-full' : 'idle';
  }
  const next: QueueState = {
    pending: pending.length,
    network,
    reason,
    uploading: running,
    uploadedNow: running ? liveProgress.uploadedNow : 0,
    totalNow: running ? liveProgress.totalNow : 0,
  };
  publish(next);
  return next;
}

/** Reaktiver Hook für die Foto-Upload-Warteschlange (Header- & Tab-Badge). */
export function useQueueState(): QueueState {
  const [s, setS] = useState<QueueState>(liveState);
  useEffect(() => {
    listeners.add(setS);
    getQueueState().catch(() => {});
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}

function mimeFor(uri: string) {
  const u = uri.toLowerCase();
  if (u.endsWith('.png')) return 'image/png';
  if (u.endsWith('.webp')) return 'image/webp';
  if (u.endsWith('.heic')) return 'image/heic';
  return 'image/jpeg';
}

/** Lädt ausstehende Fotos hoch (no-op ohne Cloud-Konto, offline oder ohne WLAN bei „nur WLAN“). */
export async function processUploadQueue(opts?: { ignoreWifiOnly?: boolean }): Promise<void> {
  if (running || Platform.OS === 'web') return;
  const state = await getQueueState();
  const canRun = state.reason === 'idle' || state.reason === 'storage-full' || (opts?.ignoreWifiOnly && state.reason === 'waiting-wifi');
  if (!canRun || state.pending === 0) return;

  running = true;
  liveProgress = { uploadedNow: 0, totalNow: state.pending };
  await getQueueState();

  try {
    const s = await getSettings();
    const db = await getDb();
    // Nur Fotos, deren Zeile schon in der Cloud ist (server_seq gesetzt)
    const photos = await db.getAllAsync<{ id: string; uri: string; owner_id: string | null }>(
      `SELECT id, uri, owner_id FROM photos WHERE upload_status = 'pending' AND uri <> '' AND server_seq IS NOT NULL AND deleted_at IS NULL ORDER BY taken_at`,
    );
    liveProgress = { uploadedNow: 0, totalNow: photos.length };
    // Konten mit vollem Speicher: deren übrige Fotos in diesem Durchlauf nicht unnötig senden
    const fullOwners = new Set<string>();
    await getQueueState();

    for (const p of photos) {
      const owner = p.owner_id ?? s.accountId;
      if (fullOwners.has(owner)) continue;
      const f = new File(p.uri);
      if (!f.exists) {
        await db.runAsync(`UPDATE photos SET upload_status = 'local_only' WHERE id = ?`, [p.id]);
        continue;
      }
      try {
        const res = await f.upload(`${s.cloudUrl}/api/v1/photos/${p.id}/file`, {
          httpMethod: 'PUT',
          headers: await authHeader(s.cloudUrl),
          mimeType: mimeFor(p.uri),
        });
        if (res.status >= 200 && res.status < 300) {
          await db.runAsync(`UPDATE photos SET upload_status = 'uploaded', remote_file = 1 WHERE id = ?`, [p.id]);
          liveProgress.uploadedNow++;
          await getQueueState();
        } else if (res.status === 507) {
          fullOwners.add(owner); // bleibt in der Warteschlange, bis wieder Platz ist
        } else if (res.status === 410 || res.status === 403 || res.status === 415 || res.status === 413) {
          // gelöscht, keine Berechtigung oder unbrauchbar: nicht endlos wiederholen
          await db.runAsync(`UPDATE photos SET upload_status = 'local_only' WHERE id = ?`, [p.id]);
        }
      } catch (e) {
        console.warn('[Upload]', e);
        break; // Netzproblem – später erneut
      }
    }
    storageFull = fullOwners.size > 0;
    notifyChange();
  } finally {
    running = false;
    liveProgress = { uploadedNow: 0, totalNow: 0 };
    await getQueueState().catch(() => {});
  }
}

/** Startet den Hintergrund-Watcher: bei Netzwechsel und Datenänderungen Status aktualisieren und Warteschlange abarbeiten. */
export function startUploadWatcher(): () => void {
  getQueueState().catch(() => {});
  processUploadQueue().catch(() => {});
  const sub = Network.addNetworkStateListener(() => {
    getQueueState().catch(() => {});
    processUploadQueue().catch(() => {});
  });
  const unsubChanges = subscribeChanges(() => {
    getQueueState().catch(() => {});
  });
  return () => {
    sub.remove();
    unsubChanges();
  };
}
