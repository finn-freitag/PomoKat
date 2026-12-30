import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { getSettings } from '@/db/repo';
import type { IconName } from '@/domain/constants';
import { formatDate } from '@/lib/date';
import { useData } from '@/lib/store';
import { syncNow, useSyncState } from '@/services/sync';
import { processUploadQueue, useQueueState, type QueueState } from '@/services/uploadQueue';
import { colors, font, radius, space } from '@/theme';
import { Sheet } from './Sheet';
import { Button, haptic, Icon, KeyValue, Row, T } from './ui';

const QUEUE_REASON_LABELS: Record<QueueState['reason'], string> = {
  'no-cloud': 'Lokal gespeichert (kein Cloud-Konto verbunden)',
  'waiting-wifi': 'Wartet auf WLAN',
  offline: 'Offline – Upload folgt automatisch bei Netzverbindung',
  uploading: 'Foto-Upload läuft …',
  'storage-full': 'Speicher in der Cloud voll – die Fotos bleiben auf diesem Gerät, bis wieder Platz ist',
  idle: 'Bereit / alles hochgeladen',
};

export type SyncSummary = {
  hasAccount: boolean;
  sessionExpired: boolean;
  busy: boolean;
  hasError: boolean;
  errorText: string;
  pendingSync: number;
  pendingPhotos: number;
  waitingCount: number;
  tabBadge: string | number | undefined;
  tabBadgeColor: string;
  shortLabel: string;
  icon: IconName;
  tone: 'ok' | 'info' | 'warn' | 'error' | 'neutral';
};

export function useSyncSummary(): SyncSummary {
  const { data: settings } = useData(getSettings);
  const sync = useSyncState();
  const queue = useQueueState();

  const hasAccount = !!settings?.accountId;
  const sessionExpired = hasAccount && !sync.loggedIn && !sync.running;
  const errorText = sync.lastError || settings?.lastSyncError || '';
  const isOfflineNotice = errorText.startsWith('Offline');
  const hasError = hasAccount && (sessionExpired || (!!errorText && !isOfflineNotice));
  const busy = sync.running || queue.uploading;

  const pendingSync = hasAccount ? sync.pending : 0;
  const pendingPhotos = hasAccount ? queue.pending : 0;
  const waitingCount = pendingSync + pendingPhotos;

  let tabBadge: string | number | undefined;
  let tabBadgeColor: string = colors.info;
  let shortLabel = 'Lokal';
  let icon: IconName = 'cellphone-check';
  let tone: SyncSummary['tone'] = 'neutral';

  if (!hasAccount) {
    shortLabel = 'Lokal';
    icon = 'cellphone-check';
    tone = 'neutral';
    tabBadge = undefined;
  } else if (busy) {
    shortLabel = queue.uploading && queue.totalNow > 0 ? `Foto ${queue.uploadedNow + 1}/${queue.totalNow}` : 'Sync …';
    icon = 'cloud-sync-outline';
    tone = 'info';
    tabBadge = waitingCount > 0 ? waitingCount : '…';
    tabBadgeColor = colors.info;
  } else if (hasError) {
    shortLabel = sessionExpired ? 'Anmelden' : 'Sync-Fehler';
    icon = 'cloud-alert';
    tone = 'error';
    tabBadge = '!';
    tabBadgeColor = colors.accent;
  } else if (waitingCount > 0) {
    if (pendingPhotos > 0 && pendingSync === 0) {
      shortLabel = queue.reason === 'storage-full' ? 'Speicher voll' : queue.reason === 'waiting-wifi' ? `${pendingPhotos} WLAN` : `${pendingPhotos} Foto${pendingPhotos === 1 ? '' : 's'}`;
      icon = 'cloud-upload-outline';
    } else {
      shortLabel = isOfflineNotice || queue.network === 'offline' ? `Offline (${waitingCount})` : `${waitingCount} offen`;
      icon = isOfflineNotice || queue.network === 'offline' ? 'cloud-off-outline' : 'cloud-upload-outline';
    }
    tone = isOfflineNotice || queue.reason === 'waiting-wifi' || queue.reason === 'storage-full' || queue.network === 'offline' ? 'warn' : 'info';
    tabBadge = waitingCount;
    tabBadgeColor = tone === 'warn' ? colors.warn : colors.info;
  } else {
    shortLabel = 'Sync ✓';
    icon = 'cloud-check-outline';
    tone = 'ok';
    tabBadge = undefined;
  }

  return {
    hasAccount,
    sessionExpired,
    busy,
    hasError,
    errorText,
    pendingSync,
    pendingPhotos,
    waitingCount,
    tabBadge,
    tabBadgeColor,
    shortLabel,
    icon,
    tone,
  };
}

const TONE_COLORS: Record<SyncSummary['tone'], { fg: string; bg: string; border: string }> = {
  ok: { fg: colors.primaryDark, bg: colors.primarySoft, border: colors.primary },
  info: { fg: colors.info, bg: colors.infoSoft, border: colors.info },
  warn: { fg: colors.warn, bg: colors.warnSoft, border: colors.warn },
  error: { fg: colors.accent, bg: colors.accentSoft, border: colors.accent },
  neutral: { fg: colors.textMuted, bg: colors.surfaceAlt, border: colors.border },
};

/**
 * Kompakte, jederzeit sichtbare Sync- & Foto-Upload-Statusanzeige für Header
 * und Kartenansicht. Ein Tipp öffnet Details und Sofort-Aktionen.
 */
export function SyncStatusControl({ variant = 'header' }: { variant?: 'header' | 'map' }) {
  const summary = useSyncSummary();
  const { data: settings } = useData(getSettings);
  const sync = useSyncState();
  const queue = useQueueState();
  const [open, setOpen] = useState(false);

  // Auf der Karte im rein lokalen Modus ohne Konto dezent ausblenden, damit mehr Luftbild frei bleibt
  if (variant === 'map' && !summary.hasAccount) return null;

  const palette = TONE_COLORS[summary.tone];
  const lastSync = sync.lastSyncAt || settings?.lastSyncAt || '';

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Synchronisationsstatus: ${summary.shortLabel}`}
        onPress={() => {
          haptic();
          setOpen(true);
        }}
        style={({ pressed }) => [
          styles.pill,
          variant === 'map' ? styles.pillMap : styles.pillHeader,
          { backgroundColor: palette.bg, borderColor: palette.border },
          pressed && { opacity: 0.75 },
        ]}>
        {summary.busy ? (
          <ActivityIndicator size="small" color={palette.fg} />
        ) : (
          <Icon name={summary.icon} size={18} color={palette.fg} />
        )}
        <Text style={[styles.pillText, { color: palette.fg }]} numberOfLines={1}>
          {summary.shortLabel}
        </Text>
      </Pressable>

      <Sheet visible={open} onClose={() => setOpen(false)} title="Sync- & Foto-Status">
        {!summary.hasAccount ? (
          <View style={{ gap: space.sm }}>
            <Row gap={space.sm}>
              <Icon name="shield-check-outline" size={26} color={colors.primary} />
              <T bold style={{ flex: 1 }}>
                Lokaler Offline-Modus aktiv
              </T>
            </Row>
            <T muted size={font.small}>
              Alle Flächen, Bäume und Fotos werden direkt auf diesem Gerät gespeichert. Optional kannst du dich unter „Mehr“ mit einer PomoKat-Cloud verbinden oder ein lokales ZIP-Komplett-Backup erstellen.
            </T>
            <Button
              title="Cloud & Datensicherung öffnen"
              icon="cog-outline"
              onPress={() => {
                setOpen(false);
                router.navigate('/settings');
              }}
            />
          </View>
        ) : (
          <View style={{ gap: space.sm }}>
            <KeyValue k="Konto" v={settings?.accountUsername ? `@${settings.accountUsername}` : settings?.accountName || 'Verbunden'} />
            <KeyValue
              k="Letzter Abgleich"
              v={
                sync.running
                  ? 'Synchronisiere …'
                  : lastSync
                    ? `${formatDate(lastSync)} · ${new Date(lastSync).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`
                    : 'noch nie'
              }
            />
            <KeyValue k="Offene Datenänderungen" v={String(summary.pendingSync)} />
            <KeyValue
              k="Foto-Warteschlange"
              v={
                queue.uploading && queue.totalNow > 0
                  ? `Lädt hoch (${queue.uploadedNow}/${queue.totalNow}) …`
                  : `${queue.pending} ${queue.pending === 1 ? 'Foto' : 'Fotos'}`
              }
            />
            {queue.pending > 0 ? (
              <T muted size={font.small}>
                Foto-Upload: {QUEUE_REASON_LABELS[queue.reason]}
              </T>
            ) : null}
            {summary.sessionExpired ? (
              <T size={font.small} style={{ color: colors.accent, fontWeight: '700' }}>
                Sitzung abgelaufen – bitte unter „Mehr → PomoKat-Cloud“ neu anmelden.
              </T>
            ) : summary.errorText ? (
              <T size={font.small} style={{ color: summary.hasError ? colors.accent : colors.warn }}>
                {summary.errorText}
              </T>
            ) : null}

            <Button
              title={sync.running ? 'Synchronisiere …' : 'Jetzt synchronisieren'}
              icon="cloud-sync-outline"
              disabled={sync.running || summary.sessionExpired}
              onPress={async () => {
                await syncNow();
                await processUploadQueue();
              }}
            />
            {queue.pending > 0 && queue.reason === 'waiting-wifi' && !queue.uploading ? (
              <Button
                title="Fotos jetzt über Mobilfunk hochladen"
                icon="cloud-upload-outline"
                variant="secondary"
                onPress={async () => {
                  await syncNow();
                  await processUploadQueue({ ignoreWifiOnly: true });
                }}
              />
            ) : null}
            <Button
              title="Cloud-Einstellungen öffnen"
              icon="cog-outline"
              variant="ghost"
              onPress={() => {
                setOpen(false);
                router.navigate('/settings');
              }}
            />
          </View>
        )}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: space.md,
  },
  pillHeader: {
    minHeight: 36,
    marginRight: space.md,
  },
  pillMap: {
    minHeight: 40,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 4,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
