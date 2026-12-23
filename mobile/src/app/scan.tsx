import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Linking from 'expo-linking';
import { router, Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Field, haptic, Icon, Input, Row, Screen, T } from '@/components/ui';
import { findTreeByShortIdOrId } from '@/db/repo';
import { parseQrPayload } from '@pomokat/shared';
import { colors, font, radius, space } from '@/theme';

type MissState = {
  raw: string;
  label: string;
  url?: string;
};

export default function QrScanScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [manualId, setManualId] = useState('');
  const [miss, setMiss] = useState<MissState | null>(null);
  const busyRef = useRef(false);

  async function resolveCode(raw: string) {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const parsed = parseQrPayload(raw);
      if (!parsed) {
        haptic('warning');
        setMiss({
          raw,
          label: 'Kein PomoKat-QR-Code oder gültige Baum-ID erkannt.',
          url: /^https:\/\//i.test(raw.trim()) ? raw.trim() : undefined,
        });
        return;
      }

      if (parsed.kind === 'meadow_short_id') {
        haptic('warning');
        setMiss({
          raw,
          label: `Dies ist eine Wiesen-Plakette (ID „${parsed.shortId}“).`,
          url: parsed.url,
        });
        return;
      }

      const key = parsed.kind === 'tree_short_id' ? parsed.shortId : parsed.id;
      const tree = await findTreeByShortIdOrId(key);
      if (tree) {
        haptic('success');
        router.replace(`/tree/${tree.id}`);
        return;
      }

      haptic('warning');
      setMiss({
        raw,
        label: `Kein lokaler Baum mit Kurz-ID „${key}“ auf diesem Gerät gefunden.`,
        url: parsed.url,
      });
    } finally {
      busyRef.current = false;
    }
  }

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: 'QR-Plakette scannen' }} />

      {Platform.OS !== 'web' ? (
        !permission ? (
          <Card>
            <T muted>Kameraberechtigung wird geprüft …</T>
          </Card>
        ) : !permission.granted ? (
          <Card>
            <Row gap={space.sm}>
              <Icon name="camera-outline" size={30} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <T bold size={font.title}>
                  Kamera für QR-Scanner freigeben
                </T>
                <T muted size={font.small}>
                  Scanne die QR-Plakette am Baum – funktioniert auf der Wiese komplett offline über die lokale Kurz-ID.
                </T>
              </View>
            </Row>
            <Button title="Kamera erlauben" icon="camera" big onPress={() => requestPermission()} />
          </Card>
        ) : (
          <View style={styles.cameraBox}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              enableTorch={torch}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={miss ? undefined : ({ data }) => resolveCode(data)}
            />
            <View pointerEvents="none" style={styles.overlay}>
              <View style={styles.reticle} />
              <Text style={styles.overlayHint}>QR-Code auf der Baumplakette anvisieren</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={torch ? 'Taschenlampe ausschalten' : 'Taschenlampe einschalten'}
              onPress={() => {
                haptic();
                setTorch((v) => !v);
              }}
              style={[styles.torchBtn, torch && styles.torchBtnActive]}>
              <Icon name={torch ? 'flashlight' : 'flashlight-off'} size={26} color={torch ? '#fff' : colors.text} />
            </Pressable>
          </View>
        )
      ) : (
        <Card>
          <T muted size={font.small}>
            Im Browser kannst du die 5-stellige Kurz-ID vom Schild (oder eine Plaketten-URL) direkt unten eingeben.
          </T>
        </Card>
      )}

      {miss ? (
        <Card style={{ backgroundColor: colors.warnSoft, borderColor: colors.warn }}>
          <Row gap={space.sm}>
            <Icon name="alert-circle-outline" size={26} color={colors.warn} />
            <T bold style={{ color: colors.warn, flex: 1 }}>
              {miss.label}
            </T>
          </Row>
          <T muted size={font.small} numberOfLines={2}>
            Gelesen: {miss.raw}
          </T>
          <Row gap={space.sm} wrap>
            <Button title="Erneut scannen" icon="qrcode-scan" onPress={() => setMiss(null)} style={{ flex: 1 }} />
            {miss.url ? (
              <Button
                title="Im Browser öffnen"
                icon="open-in-new"
                variant="secondary"
                onPress={() => Linking.openURL(miss.url!)}
                style={{ flex: 1 }}
              />
            ) : null}
          </Row>
        </Card>
      ) : null}

      <Card>
        <Field label="Kurz-ID manuell eingeben" hint="Steht auf der Plakette (z. B. 3tgsp) – öffnet das Baumprofil direkt offline.">
          <Row gap={space.sm}>
            <Input
              value={manualId}
              onChangeText={(t) => {
                setManualId(t);
                if (miss) setMiss(null);
              }}
              placeholder="z. B. 3tgsp"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={() => manualId.trim() && resolveCode(manualId)}
              style={{ flex: 1, fontFamily: 'monospace', fontWeight: '700' }}
            />
            <Button
              title="Öffnen"
              icon="arrow-right"
              disabled={!manualId.trim()}
              onPress={() => resolveCode(manualId)}
            />
          </Row>
        </Field>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cameraBox: {
    height: 320,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#000',
    borderWidth: 2,
    borderColor: colors.text,
    position: 'relative',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
  },
  reticle: {
    width: 196,
    height: 196,
    borderRadius: radius.lg,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  overlayHint: {
    color: '#FFFFFF',
    fontSize: font.small,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: space.md,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  torchBtn: {
    position: 'absolute',
    top: space.md,
    right: space.md,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  torchBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryDark,
  },
});
