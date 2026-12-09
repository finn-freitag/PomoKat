import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { DictationInput } from '@/components/DictationInput';
import { Button, Card, Field, Icon, Input, Row, Screen, SectionTitle, T, Toggle } from '@/components/ui';
import { VisibilityEditor } from '@/components/VisibilityEditor';
import { deleteMeadow, getAccountVisibility, getMeadow, updateMeadow } from '@/db/repo';
import { MEADOW_COLORS, SELF_PICK_LABEL } from '@/domain/constants';
import { isOwnerOrLocal, type Meadow, type VisibilityOverride } from '@/domain/types';
import { resolveVisibility } from '@pomokat/shared';
import { goBack } from '@/lib/nav';
import { colors, space } from '@/theme';

export default function MeadowEditScreen() {
  const { id, isNew } = useLocalSearchParams<{ id: string; isNew?: string }>();
  const [m, setM] = useState<Meadow | null>(null);
  const [accountVis, setAccountVis] = useState<VisibilityOverride>(null);

  useEffect(() => {
    getMeadow(id).then(setM);
    getAccountVisibility().then(setAccountVis);
  }, [id]);

  if (!m) return <Screen><T muted>Lädt …</T></Screen>;
  const set = <K extends keyof Meadow>(k: K, v: Meadow[K]) => setM({ ...m, [k]: v });

  async function save() {
    if (!m) return;
    const owner = isOwnerOrLocal(m);
    await updateMeadow(id, {
      name: m.name.trim() || 'Wiese',
      notes: m.notes?.trim() || null,
      owner_info: m.owner_info?.trim() || null,
      color: m.color,
      self_pick: m.self_pick,
      // Sichtbarkeit darf nur der Eigentümer ändern
      ...(owner ? { visibility: m.visibility } : {}),
    });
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

      <SectionTitle>Selbstpflücken</SectionTitle>
      <Card>
        <Toggle label={SELF_PICK_LABEL} value={m.self_pick === 1} onChange={(v) => set('self_pick', v ? 1 : 0)} hint="Gilt für alle Bäume dieser Fläche; einzelne Bäume können abweichen." />
      </Card>

      <SectionTitle>Öffentliche Sichtbarkeit</SectionTitle>
      <Card>
        {isOwnerOrLocal(m) ? (
          <VisibilityEditor value={m.visibility} parent={resolveVisibility(accountVis)} onChange={(v) => set('visibility', v)} inheritLabel="Einstellungen des Kontos übernehmen" />
        ) : (
          <T muted>Geteilt von {m.owner_name ?? 'einem anderen Nutzer'} – die Sichtbarkeit kann nur der Eigentümer ändern.</T>
        )}
      </Card>

      {!isNew && isOwnerOrLocal(m) ? (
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
