import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { DictationInput } from '@/components/DictationInput';
import { Button, Card, Field, Icon, Input, Row, Screen, SectionTitle, T, Toggle } from '@/components/ui';
import { deleteMeadow, getMeadow, updateMeadow } from '@/db/repo';
import { MEADOW_COLORS, VISIBILITY_LABELS } from '@/domain/constants';
import type { Meadow, PublicVisibility } from '@/domain/types';
import { goBack } from '@/lib/nav';
import { colors, font, space } from '@/theme';

export default function MeadowEditScreen() {
  const { id, isNew } = useLocalSearchParams<{ id: string; isNew?: string }>();
  const [m, setM] = useState<Meadow | null>(null);

  useEffect(() => {
    getMeadow(id).then(setM);
  }, [id]);

  if (!m) return <Screen><T muted>Lädt …</T></Screen>;
  const set = <K extends keyof Meadow>(k: K, v: Meadow[K]) => setM({ ...m, [k]: v });

  async function save() {
    if (!m) return;
    await updateMeadow(id, { name: m.name.trim() || 'Wiese', notes: m.notes?.trim() || null, owner_info: m.owner_info?.trim() || null, color: m.color, visibility: m.visibility });
    if (isNew) router.replace(`/meadow/${id}`);
    else goBack();
  }

  return (
    <Screen footer={<Button title="Speichern" icon="content-save" big onPress={save} />}>
      <Stack.Screen options={{ title: isNew ? 'Neue Fläche' : 'Fläche bearbeiten' }} />

      <Field label="Name">
        <Input value={m.name} onChangeText={(v) => set('name', v)} placeholder="z. B. Obstwiese am Mühlbach" selectTextOnFocus={!!isNew} />
      </Field>

      <Field label="Farbe auf der Karte">
        <Row gap={space.md} wrap>
          {MEADOW_COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => set('color', c)}
              accessibilityLabel={`Farbe ${c}`}
              accessibilityState={{ selected: m.color === c }}
              style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c, borderWidth: m.color === c ? 4 : 1.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' }}>
              {m.color === c ? <Icon name="check-bold" size={28} color={colors.text} /> : null}
            </Pressable>
          ))}
        </Row>
      </Field>

      <Field label="Eigentümer / Pächter / Adresse" hint="Privat – wird niemals öffentlich angezeigt.">
        <Input value={m.owner_info ?? ''} onChangeText={(v) => set('owner_info', v)} placeholder="optional" />
      </Field>

      <Field label="Notizen">
        <DictationInput value={m.notes ?? ''} onChangeText={(v) => set('notes', v)} placeholder="Zufahrt, Schlüssel, Besonderheiten …" />
      </Field>

      <SectionTitle>Öffentliche Infoseiten (QR)</SectionTitle>
      <Card>
        <T muted size={font.small}>
          Standard für alle Bäume dieser Fläche. Einzelne Bäume können abweichen. Pflegenotizen, Erträge und Adressen sind nie öffentlich – das schützt vor Vandalismus und Erntediebstahl.
        </T>
        {(Object.keys(VISIBILITY_LABELS) as (keyof PublicVisibility)[]).map((k) => (
          <Toggle key={k} label={VISIBILITY_LABELS[k]} value={m.visibility[k]} onChange={(v) => set('visibility', { ...m.visibility, [k]: v })} />
        ))}
      </Card>

      {!isNew ? (
        <View>
          <Button
            title="Fläche löschen"
            icon="delete-outline"
            variant="danger"
            onPress={() =>
              Alert.alert('Fläche löschen?', 'Die Bäume bleiben erhalten und verlieren nur die Zuordnung.', [
                { text: 'Abbrechen', style: 'cancel' },
                {
                  text: 'Löschen',
                  style: 'destructive',
                  onPress: async () => {
                    await deleteMeadow(id);
                    router.dismissTo('/meadows');
                  },
                },
              ])
            }
          />
        </View>
      ) : null}
    </Screen>
  );
}
