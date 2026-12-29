import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { getSettings, type Settings } from '@/db/repo';
import { formatDate } from '@/lib/date';
import { useData } from '@/lib/store';
import { DEFAULT_CLOUD_URL, finishFirstLogin, login, logout, profileUrl, signupUrl } from '@/services/account';
import { assertSecureUrl, normalizeUrl } from '@/services/cloudAuth';
import { useCloudFeatures } from '@/services/reports';
import { syncNow, useSyncState } from '@/services/sync';
import { colors, font, space } from '@/theme';
import { Button, Card, Field, Input, KeyValue, T } from './ui';

/** Abfrage mit mehreren Optionen (im Web: confirm-Fallback). */
function ask(title: string, message: string, buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[]) {
  if (Platform.OS === 'web') {
    const main = buttons.filter((b) => b.style !== 'cancel');
    // Web-Entwicklungsvariante: erste Option bestätigen, zweite per zweitem Dialog
    if (window.confirm(`${title}\n\n${message}\n\nOK = ${main[0]?.text}`)) main[0]?.onPress?.();
    else if (main[1] && window.confirm(`${main[1].text}?`)) main[1].onPress?.();
    return;
  }
  Alert.alert(title, message, buttons);
}

export function CloudSection() {
  const { data: s } = useData(getSettings);
  if (!s) return null;
  return s.accountId ? <CloudStatus s={s} /> : <CloudLogin s={s} />;
}

function CloudLogin({ s }: { s: Settings }) {
  const [url, setUrl] = useState(s.cloudUrl || DEFAULT_CLOUD_URL);
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function doLogin() {
    setBusy(true);
    setError(null);
    try {
      const { localCount } = await login(url, id, pw);
      setPw('');
      if (localCount > 0) {
        ask(
          'Lokale Daten übernehmen?',
          `Auf diesem Gerät sind ${localCount} Datensätze, die noch keinem Konto gehören. Sollen sie in dein Konto übernommen und synchronisiert werden?`,
          [
            { text: 'Übernehmen', onPress: () => finishFirstLogin(true).catch((e) => Alert.alert('Sync', String(e?.message ?? e))) },
            {
              text: 'Lokal löschen',
              style: 'destructive',
              onPress: () =>
                Alert.alert('Wirklich löschen?', 'Die lokalen Flächen, Bäume, Einträge und Fotos werden von diesem Gerät entfernt.', [
                  { text: 'Abbrechen', style: 'cancel', onPress: () => finishFirstLogin(true).catch(() => {}) },
                  { text: 'Löschen', style: 'destructive', onPress: () => finishFirstLogin(false).catch(() => {}) },
                ]),
            },
          ],
        );
      } else {
        await finishFirstLogin(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function openSignup() {
    try {
      const u = await signupUrl(url);
      if (u) Linking.openURL(u);
      else Alert.alert('Registrierung', 'Auf dieser Instanz ist die Registrierung geschlossen.');
    } catch (e) {
      Alert.alert('PomoKat-Cloud', e instanceof Error ? e.message : String(e));
    }
  }

  function openServerPrivacy() {
    try {
      const normalized = normalizeUrl(url);
      assertSecureUrl(normalized);
      Linking.openURL(`${normalized}/datenschutz`);
    } catch (e) {
      Alert.alert('PomoKat-Cloud', e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <Card>
      <T muted size={font.small}>
        Mit einem Konto synchronisierst du deine Daten mit einer PomoKat-Cloud, arbeitest im Browser weiter und teilst Flächen mit anderen. Ohne Anmeldung bleibt alles lokal auf dem Gerät.
      </T>
      <Field label="Server-Adresse">
        <Input value={url} onChangeText={setUrl} placeholder="https://pomokat.example.org" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
      </Field>
      <Field label="E-Mail oder Benutzername">
        <Input value={id} onChangeText={setId} autoCapitalize="none" autoCorrect={false} autoComplete="username" />
      </Field>
      <Field label="Passwort">
        <Input value={pw} onChangeText={setPw} secureTextEntry autoComplete="password" />
      </Field>
      {error ? <T style={{ color: colors.accent }}>{error}</T> : null}
      <Button title={busy ? 'Anmelden …' : 'Anmelden'} icon="login" onPress={doLogin} disabled={busy || !url.trim() || !id.trim() || !pw} />
      <Button title="Noch kein Konto? Auf der Website registrieren" icon="open-in-new" variant="ghost" onPress={openSignup} disabled={!url.trim()} />
      <Button title="Datenschutzerklärung des Servers" icon="shield-check-outline" variant="ghost" onPress={openServerPrivacy} disabled={!url.trim()} />
    </Card>
  );
}

function CloudStatus({ s }: { s: Settings }) {
  const sync = useSyncState();
  const features = useCloudFeatures();
  const last = sync.lastSyncAt || s.lastSyncAt;
  const err = sync.lastError || s.lastSyncError;

  function doLogout() {
    Alert.alert('Abmelden', 'Was soll mit den Daten auf diesem Gerät passieren? Geteilte Daten anderer werden in jedem Fall entfernt.', [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Lokal behalten', onPress: () => logout(true).catch(() => {}) },
      { text: 'Vom Gerät löschen', style: 'destructive', onPress: () => logout(false).catch(() => {}) },
    ]);
  }

  return (
    <Card>
      <KeyValue k="Angemeldet als" v={`${s.accountName} (@${s.accountUsername})`} />
      <KeyValue k="Server" v={s.cloudUrl.replace(/^https?:\/\//, '')} />
      <KeyValue k="Letzte Synchronisation" v={sync.running ? 'läuft …' : last ? `${formatDate(new Date(last).toISOString())} ${new Date(last).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : 'noch nie'} />
      <KeyValue k="Ausstehende Änderungen" v={String(sync.pending)} />
      {!sync.loggedIn && s.accountId ? <T style={{ color: colors.accent }}>Sitzung abgelaufen – bitte abmelden und neu anmelden.</T> : null}
      {err ? <T style={{ color: colors.warn }} size={font.small}>{err}</T> : null}
      <Button title={sync.running ? 'Synchronisiere …' : 'Jetzt synchronisieren'} icon="cloud-sync-outline" onPress={() => syncNow()} disabled={sync.running} />
      <View style={{ gap: space.sm }}>
        <Button title="Profil-Kacheln" icon="view-dashboard-outline" variant="secondary" onPress={() => router.push('/cloud/profile')} />
        <Button title="Freigaben" icon="account-multiple-outline" variant="secondary" onPress={() => router.push('/cloud/shares')} />
        {features?.blocking ? <Button title="Blockierte Personen" icon="account-cancel-outline" variant="secondary" onPress={() => router.push('/cloud/blocks')} /> : null}
        <Button title="Sichtbarkeit (Konto-Standard)" icon="eye-outline" variant="secondary" onPress={() => router.push('/cloud/visibility')} />
        <Button title="Arbeitsstunden" icon="clock-outline" variant="secondary" onPress={() => router.push('/cloud/work')} />
        <Button title="QR-Plaketten (PDF)" icon="qrcode" variant="secondary" onPress={() => router.push('/cloud/plaques')} />
        <Button
          title="Mein Profil im Browser"
          icon="open-in-new"
          variant="ghost"
          onPress={async () => {
            const u = await profileUrl();
            if (u) Linking.openURL(u);
          }}
        />
        <Button
          title="Konto, Datenexport & Löschen (Browser)"
          icon="account-cog-outline"
          variant="ghost"
          onPress={() => {
            if (s.cloudUrl) Linking.openURL(`${s.cloudUrl}/app/settings`);
          }}
        />
      </View>
      <Button title="Abmelden" icon="logout" variant="danger" onPress={doLogout} />
    </Card>
  );
}
