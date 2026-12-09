import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { DictationInput } from '@/components/DictationInput';
import { Button, Card, Field, Icon, Input, Row, Screen, SectionTitle, T, Toggle } from '@/components/ui';
import { VisibilityEditor } from '@/components/VisibilityEditor';
import { deleteMeadow, getAccountVisibility, getMeadow, updateMeadow } from '@/db/repo';
import { MEADOW_COLORS, SELF_PICK_LABEL } from '@/domain/constants';
import { isOwnerOrLocal, type Meadow, type VisibilityOverride } from '@/domain/types';
import { parseGermanDate, resolveVisibility } from '@pomokat/shared';
import { formatDate } from '@/lib/date';
import { goBack } from '@/lib/nav';
import { colors, space } from '@/theme';

export default function MeadowEditScreen() {
  const { id, isNew } = useLocalSearchParams<{ id: string; isNew?: string }>();
  const [m, setM] = useState<Meadow | null>(null);
  const [accountVis, setAccountVis] = useState<VisibilityOverride>(null);
  const [since, setSince] = useState('');

  useEffect(() => {
    getMeadow(id).then((x) => {
      setM(x);
      const ms = x?.managed_since;
      setSince(ms ? (ms.length >= 10 ? formatDate(ms) : ms) : '');
    });
    getAccountVisibility().then(setAccountVis);
  }, [id]);

  if (!m) return <Screen><T muted>Lädt …</T></Screen>;
  const set = <K extends keyof Meadow>(k: K, v: Meadow[K]) => setM({ ...m, [k]: v });

  async function save() {
    if (!m) return;
    // „Bewirtschaftung seit“: Jahr (2015) oder Datum TT.MM.JJJJ
    const t = since.trim();
    const managedSince = !t ? null : /^\d{4}$/.test(t) ? t : parseGermanDate(t);
    if (t && !managedSince) {
      Alert.alert('Bewirtschaftung seit', 'Bitte ein Jahr (z. B. 2015) oder ein Datum (TT.MM.JJJJ) eingeben.');
      return;
    }
    const owner = isOwnerOrLocal(m);
    await updateMeadow(id, {
      parcel: m.parcel?.trim() || null,
      funding_program: m.funding_program?.trim() || null,
      contract_number: m.contract_number?.trim() || null,
      managed_since: managedSince,
      name: m.name.trim() || 'Fläche',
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

      <SectionTitle>Förder- und Flächenangaben</SectionTitle>
      <T muted>Privat – erscheinen nie öffentlich, aber im Maßnahmennachweis der Fläche.</T>
      <Field label="Gemarkung / Flur / Flurstück">
        <Input value={m.parcel ?? ''} onChangeText={(v) => set('parcel', v)} placeholder="z. B. Musterdorf, Flur 3, Flst. 112/4" />
      </Field>
      <Field label="Förderprogramm">
        <Input value={m.funding_program ?? ''} onChangeText={(v) => set('funding_program', v)} placeholder="z. B. VNP, FAKT, Vertragsnaturschutz" />
      </Field>
      <Field label="Vertrags- / Antragsnummer">
        <Input value={m.contract_number ?? ''} onChangeText={(v) => set('contract_number', v)} placeholder="optional" />
      </Field>
      <Field label="Bewirtschaftung seit" hint="Jahr oder Datum (TT.MM.JJJJ)">
        <Input value={since} onChangeText={setSince} placeholder="z. B. 2015" keyboardType="numbers-and-punctuation" />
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
