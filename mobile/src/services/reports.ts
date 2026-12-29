import { useEffect, useState } from 'react';

import type { BlockedUser, InstanceInfo, ReportMode, ReportRequest } from '@pomokat/shared';
import { getSettings } from '@/db/repo';
import { useData } from '@/lib/store';
import { cloud, getShares } from './account';
import { api, fetchInstance } from './cloudAuth';
import { syncNow } from './sync';

/**
 * Melden und Blockieren über die verbundene Cloud. Beides geht nur online:
 * Meldungen werden nicht auf dem Gerät gespeichert oder später nachgeschickt.
 */

/** Was die verbundene Cloud kann. Ältere Server melden die Felder nicht. */
export type CloudFeatures = {
  baseUrl: string;
  instanceName: string;
  reportMode: ReportMode;
  reportEmail: string | null;
  terms: boolean;
  blocking: boolean;
};

const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; features: Promise<CloudFeatures> }>();

const toFeatures = (baseUrl: string, i: InstanceInfo): CloudFeatures => ({
  baseUrl,
  instanceName: i.name,
  reportMode: i.report_mode ?? 'off',
  reportEmail: i.report_email ?? null,
  terms: i.terms === true,
  blocking: i.blocking === true,
});

/** Fähigkeiten der Cloud (kurz zwischengespeichert). Wirft, wenn sie nicht erreichbar ist. */
export function loadCloudFeatures(url: string): Promise<CloudFeatures> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.features;
  const features = fetchInstance(url).then((i) => toFeatures(url, i));
  cache.set(url, { at: Date.now(), features });
  // Fehlschläge nicht merken, damit der nächste Versuch wieder fragt
  features.catch(() => cache.delete(url));
  return features;
}

/** Fähigkeiten der verbundenen Cloud; null = nicht angemeldet, noch unbekannt oder offline. */
export function useCloudFeatures(): CloudFeatures | null {
  const { data: s } = useData(getSettings);
  const url = s?.accountId ? s.cloudUrl : '';
  const [features, setFeatures] = useState<CloudFeatures | null>(null);
  useEffect(() => {
    if (!url) return;
    let active = true;
    loadCloudFeatures(url)
      .then((f) => active && setFeatures(f))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [url]);
  return features && features.baseUrl === url ? features : null;
}

export async function connectedCloudFeatures(): Promise<CloudFeatures> {
  return loadCloudFeatures(await cloud());
}

export async function sendReport(r: ReportRequest) {
  await api(await cloud(), '/api/v1/reports', { method: 'POST', body: JSON.stringify(r) });
}

export async function getBlocks(): Promise<BlockedUser[]> {
  return (await api<{ blocks: BlockedUser[] }>(await cloud(), '/api/v1/blocks')).blocks;
}

/** Wie viel ich dieser Person selbst freigegeben habe (bleibt beim Blockieren bestehen). */
export async function countSharesTo(userId: string): Promise<number> {
  return (await getShares()).given.filter((s) => s.target_user_id === userId).length;
}

/** Blockieren entfernt die Freigaben der Person; der Sync räumt ihre Daten vom Gerät. */
export async function blockUser(userId: string) {
  await api(await cloud(), '/api/v1/blocks', { method: 'POST', body: JSON.stringify({ user: userId }) });
  syncNow().catch(() => {});
}

export async function unblockUser(userId: string) {
  await api(await cloud(), `/api/v1/blocks/${userId}`, { method: 'DELETE' });
}
