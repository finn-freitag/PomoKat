import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { setSetting, type Settings } from '@/db/repo';
import type { IconName } from '@/domain/constants';
import { DEFAULT_TILE_SOURCE, STATE_DOP_SOURCES, TILE_SOURCES } from '@/map/tileSources';
import { createDemoMeadow } from '@/services/demoMeadow';
import type { LatLng } from '@pomokat/shared';
import { colors, font, space } from '@/theme';
import { Button, Card, Chip, Field, Icon, Input, Row, T } from './ui';

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'wifi-off',
    title: '100 % offline auf der Wiese',
    text: 'Ohne Konto sofort nutzbar. Alle Daten bleiben lokal auf deinem Gerät – Cloud-Sync ist komplett optional.',
  },
  {
    icon: 'map-marker-radius',
    title: 'Amtliche Luftbilder & GPS-Mittelung',
    text: 'Zeichne Wiesen-Umrisse, verorte Bäume zentimetergenau auf 10–40-cm-Orthophotos und scanne QR-Plaketten.',
  },
  {
    icon: 'food-apple-outline',
    title: '2-Tap-Pflege & 162 Obstsorten',
    text: 'Schnitt, Misteln, Ertrag, Alternanz, Fotos und Sortenbestimmung mit großen Tasten für den Feldeinsatz.',
  },
];

export function OnboardingModal({
  visible,
  settings,
  onFinished,
}: {
  visible: boolean;
  settings: Settings;
  onFinished: (action: { fitPolygon?: LatLng[]; flyTo?: { lat: number; lng: number; zoom: number } }) => void;
}) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(settings.userName);
  const [tileId, setTileId] = useState(settings.tileSource || DEFAULT_TILE_SOURCE);
  const [busy, setBusy] = useState<'demo' | 'empty' | null>(null);

  if (!visible) return null;

  async function saveBasics() {
    if (name.trim() !== settings.userName) await setSetting('userName', name.trim(), true);
    if (tileId !== settings.tileSource) await setSetting('tileSource', tileId, true);
    await setSetting('onboardingDone', true, true);
  }

  async function startWithDemo() {
    setBusy('demo');
    try {
      await saveBasics();
      const { polygon } = await createDemoMeadow();
      onFinished({ fitPolygon: polygon });
    } finally {
      setBusy(null);
    }
  }

  async function startWithImport() {
    await saveBasics();
    await setSetting('onboardingDone', true);
    onFinished({});
    router.push('/import');
  }

  async function startEmpty() {
    setBusy('empty');
    try {
      await saveBasics();
      let flyTo: { lat: number; lng: number; zoom: number } | undefined;

      if (Platform.OS !== 'web') {
        try {
          const perm = await Location.requestForegroundPermissionsAsync();
          if (perm.granted) {
            const loc = await Location.getLastKnownPositionAsync();
            if (loc) {
              flyTo = { lat: loc.coords.latitude, lng: loc.coords.longitude, zoom: 17 };
            }
          }
        } catch {}
      }

      if (!flyTo) {
        const chosen = TILE_SOURCES.find((s) => s.id === tileId);
        if (chosen?.center) flyTo = chosen.center;
      }

      if (flyTo) {
        await setSetting('lastMapView', JSON.stringify(flyTo), true);
      }
      await setSetting('onboardingDone', true);
      onFinished({ flyTo });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal visible animationType="slide" statusBarTranslucent onRequestClose={startEmpty}>
      <View style={[styles.root, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.md }]}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <View style={styles.logoCircle}>
              <Icon name="tree" size={42} color="#fff" />
            </View>
            <T bold size={font.h1} style={{ textAlign: 'center' }}>
              Willkommen bei PomoKat
            </T>
            <T muted style={{ textAlign: 'center' }}>
              Streuobstwiesen dokumentieren, pflegen und Sorten erhalten.
            </T>
          </View>

          <Card>
            {FEATURES.map((f) => (
              <Row key={f.title} gap={space.md} style={{ alignItems: 'flex-start' }}>
                <View style={styles.featIcon}>
                  <Icon name={f.icon} size={24} color={colors.primary} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T bold>{f.title}</T>
                  <T muted size={font.small}>
                    {f.text}
                  </T>
                </View>
              </Row>
            ))}
          </Card>

          <Card>
            <Field label="Dein Name (optional)" hint="Wird bei Schnitteinträgen und Bestimmungen vorgeschlagen.">
              <Input value={name} onChangeText={setName} placeholder="Vor- und Nachname" />
            </Field>

            <Field label="Karte wählen" hint="Wähle dein Bundesland für amtliche Luftbilder (DOP) mit hoher Schärfe und Offline-Download. Die Straßenkarte funktioniert überall. Ändern kannst du das jederzeit unter „Mehr“.">
              <Row wrap gap={space.xs}>
                <Chip label="Straßenkarte (OSM)" selected={tileId === DEFAULT_TILE_SOURCE} onPress={() => setTileId(DEFAULT_TILE_SOURCE)} />
                {STATE_DOP_SOURCES.map((d) => (
                  <Chip
                    key={d.id}
                    label={`DOP ${d.shortName ?? d.name}`}
                    selected={tileId === d.id}
                    onPress={() => setTileId(d.id)}
                  />
                ))}
              </Row>
            </Field>
          </Card>

          <View style={{ gap: space.sm }}>
            <Button
              title="Mit Beispielwiese starten (empfohlen zum Testen)"
              icon="sprout"
              big
              loading={busy === 'demo'}
              disabled={busy != null}
              onPress={startWithDemo}
            />
            <Button
              title="Bestandsdaten oder Backup importieren"
              icon="file-import-outline"
              variant="secondary"
              disabled={busy != null}
              onPress={startWithImport}
            />
            <Button
              title="Leer starten & eigene Fläche anlegen"
              icon="map-marker-plus"
              variant="ghost"
              loading={busy === 'empty'}
              disabled={busy != null}
              onPress={startEmpty}
            />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingBottom: space.xl,
    gap: space.lg,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  hero: {
    alignItems: 'center',
    gap: space.xs,
    paddingTop: space.sm,
  },
  logoCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.primary,
    borderWidth: 3,
    borderColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  featIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
