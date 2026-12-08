import * as Network from 'expo-network';

import { getSettings, listPendingUploads } from '@/db/repo';

/**
 * Upload-Warteschlange für Fotos.
 *
 * Fotos landen zuerst lokal. Sobald eine PomoKat-Cloud konfiguriert ist und
 * (je nach Einstellung) WLAN verfügbar ist, werden sie hochgeladen.
 * Die eigentliche Übertragung folgt mit der Cloud-Synchronisation – bis dahin
 * bleibt die Warteschlange bestehen und nichts geht verloren.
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
  const [pending, settings, net] = await Promise.all([listPendingUploads(), getSettings(), Network.getNetworkStateAsync().catch(() => null)]);
  const network = net ? networkKind(net) : 'unknown';
  let reason: QueueState['reason'] = 'idle';
  if (pending.length) {
    if (!settings.cloudUrl) reason = 'no-cloud';
    else if (network === 'offline') reason = 'offline';
    else if (settings.uploadWifiOnly && network !== 'wifi') reason = 'waiting-wifi';
    else reason = running ? 'uploading' : 'idle';
  }
  return { pending: pending.length, network, reason };
}

/** Versucht, ausstehende Fotos hochzuladen (no-op solange keine Cloud eingerichtet ist). */
export async function processUploadQueue(): Promise<void> {
  if (running) return;
  const state = await getQueueState();
  if (state.reason !== 'idle' || state.pending === 0) return;
  running = true;
  try {
    // TODO(Cloud-Sync): Fotos an `${settings.cloudUrl}/api/photos` übertragen
    // (File#upload, multipart) und danach updatePhoto(id, { upload_status: 'uploaded' }).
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
