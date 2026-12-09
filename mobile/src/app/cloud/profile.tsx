import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { Button, Card, Field, Icon, Input, Row, Screen, SectionTitle, T, Toggle } from '@/components/ui';
import { PROFILE_TILES, type ProfileSettings } from '@pomokat/shared';
import type { IconName } from '@/domain/constants';
import { getProfile, saveProfile } from '@/services/account';
import { colors, font, radius, space } from '@/theme';

/** Profil-Kacheln: ein-/ausblenden, Reihenfolge (Pfeile), öffentlich/privat – wie im Web. */
export default function CloudProfileScreen() {
  const [p, setP] = useState<ProfileSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getProfile()
      .then(setP)
      .catch((e) => setError(String(e?.message ?? e)));
  }, []);

  if (!p) return <Screen><Stack.Screen options={{ title: 'Profil-Kacheln' }} /><T muted>{error ?? 'Lädt …'}</T></Screen>;

  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= p.tiles.length) return;
    const tiles = [...p.tiles];
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    setP({ ...p, tiles });
  };
  const setTile = (i: number, patch: Partial<ProfileSettings['tiles'][number]>) => setP({ ...p, tiles: p.tiles.map((t, k) => (k === i ? { ...t, ...patch } : t)) });

  async function save() {
    if (!p) return;
    setSaving(true);
    try {
      setP(await saveProfile(p));
      Alert.alert('Profil', 'Gespeichert.');
    } catch (e) {
      Alert.alert('Profil', String((e as Error).message));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen footer={<Button title={saving ? 'Speichern …' : 'Speichern'} icon="content-save" big onPress={save} disabled={saving} />}>
      <Stack.Screen options={{ title: 'Profil-Kacheln' }} />
      <Card>
        <Toggle label="Profil komplett privat" value={p.mode === 'hidden'} onChange={(v) => setP({ ...p, mode: v ? 'hidden' : 'public' })} hint="Für Fremde existiert die Seite dann nicht. Personen mit Freigabe sehen sie weiterhin." />
      </Card>
      <Field label="Über mich">
        <Input value={p.about} onChangeText={(v) => setP({ ...p, about: v })} multiline style={{ minHeight: 100, textAlignVertical: 'top' }} placeholder="z. B. Streuobstverein Musterdorf e. V." />
      </Field>
      <SectionTitle>Kacheln</SectionTitle>
      <T muted size={font.small}>
        Reihenfolge mit den Pfeilen ändern. Private Kacheln siehst nur du und Personen, mit denen du etwas teilst. Die Sichtbarkeit jeder Fläche und jedes Baums gilt zusätzlich.
      </T>
      {p.tiles.map((t, i) => {
        const m = PROFILE_TILES.find((x) => x.type === t.type)!;
        return (
          <View key={t.type} style={{ borderWidth: 2, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface, padding: space.md, gap: space.sm }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row style={{ flex: 1 }}>
                <Icon name={m.icon as IconName} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <T bold>{m.label}</T>
                  <T muted size={font.small}>{m.hint}</T>
                </View>
              </Row>
              <Pressable onPress={() => move(i, -1)} accessibilityLabel={`${m.label} nach oben`} style={{ padding: space.sm, opacity: i === 0 ? 0.3 : 1 }}>
                <Icon name="arrow-up" />
              </Pressable>
              <Pressable onPress={() => move(i, 1)} accessibilityLabel={`${m.label} nach unten`} style={{ padding: space.sm, opacity: i === p.tiles.length - 1 ? 0.3 : 1 }}>
                <Icon name="arrow-down" />
              </Pressable>
            </Row>
            <Toggle label="Anzeigen" value={t.enabled} onChange={(v) => setTile(i, { enabled: v })} />
            {t.enabled ? <Toggle label="Öffentlich" value={t.public} onChange={(v) => setTile(i, { public: v })} /> : null}
          </View>
        );
      })}
    </Screen>
  );
}
