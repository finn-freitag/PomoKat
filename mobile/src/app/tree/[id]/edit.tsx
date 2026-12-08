import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { DictationInput } from '@/components/DictationInput';
import { Button, Card, Chip, ChoiceGroup, Field, Input, NumberStepper, Row, Screen, SectionTitle, T, Toggle } from '@/components/ui';
import { deleteTree, getMeadow, getTree, listMeadows, updateTree } from '@/db/repo';
import { DEFAULT_VISIBILITY, ROOTSTOCKS, STEM_FORMS, VISIBILITY_LABELS } from '@/domain/constants';
import type { PublicVisibility, StemForm, Tree } from '@/domain/types';
import { goBack } from '@/lib/nav';
import { useData } from '@/lib/store';
import { font, space } from '@/theme';

export default function TreeEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: meadows = [] } = useData(listMeadows);
  const [t, setT] = useState<Tree | null>(null);
  const [inheritVis, setInheritVis] = useState(true);

  useEffect(() => {
    getTree(id).then((tree) => {
      setT(tree);
      setInheritVis(!tree?.visibility);
    });
  }, [id]);

  const meadowId = t?.meadow_id ?? null;
  const { data: meadow } = useData(() => (meadowId ? getMeadow(meadowId) : Promise.resolve(null)), [meadowId]);
  const meadowVis: PublicVisibility = meadow?.visibility ?? DEFAULT_VISIBILITY;

  if (!t) return <Screen><T muted>Lädt …</T></Screen>;

  const set = <K extends keyof Tree>(k: K, v: Tree[K]) => setT({ ...t, [k]: v });
  const vis = t.visibility ?? meadowVis;

  async function save() {
    if (!t) return;
    await updateTree(id, {
      label: t.label?.trim() || null,
      meadow_id: t.meadow_id,
      planting_year: t.planting_year,
      stem_form: t.stem_form,
      rootstock: t.rootstock?.trim() || null,
      notes: t.notes?.trim() || null,
      sponsorship: t.sponsorship?.trim() || null,
      visibility: inheritVis ? null : vis,
    });
    goBack();
  }

  function remove() {
    Alert.alert('Baum löschen?', 'Der Baum wird mit allen Sorten, Einträgen und Fotos entfernt.', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: async () => {
          await deleteTree(id);
          router.dismissTo('/trees');
        },
      },
    ]);
  }

  const year = new Date().getFullYear();

  return (
    <Screen footer={<Button title="Speichern" icon="content-save" big onPress={save} />}>
      <Stack.Screen options={{ title: 'Profil bearbeiten' }} />

      <Field label="Baumnummer / Bezeichnung" hint="Wird auf der Karte im Marker angezeigt (max. 4 Zeichen sichtbar).">
        <Input value={t.label ?? ''} onChangeText={(v) => set('label', v)} placeholder="z. B. 12" />
      </Field>

      <Field label="Fläche">
        <ChoiceGroup options={meadows.map((m) => ({ value: m.id, label: m.name }))} value={t.meadow_id} onChange={(v) => set('meadow_id', v)} allowDeselect />
        {!meadows.length ? <T muted size={font.small}>Noch keine Flächen angelegt.</T> : null}
      </Field>

      <Field label="Pflanzjahr" hint="Bei Altbäumen geschätzt – lieber ungefähr als gar nicht.">
        <NumberStepper value={t.planting_year} onChange={(v) => set('planting_year', v == null ? null : Math.round(v))} min={1800} max={year} start={year} placeholder="unbekannt" />
        <Row wrap gap={space.sm}>
          {[year, year - 1, year - 5, year - 10].map((y) => (
            <Chip key={y} label={String(y)} selected={t.planting_year === y} onPress={() => set('planting_year', y)} />
          ))}
        </Row>
      </Field>

      <Field label="Stammform">
        <ChoiceGroup options={STEM_FORMS.map((s) => ({ value: s.value, label: s.label }))} value={t.stem_form} onChange={(v) => set('stem_form', v as StemForm | null)} allowDeselect />
      </Field>

      <Field label="Unterlage">
        <Row wrap gap={space.sm}>
          {ROOTSTOCKS.map((r) => (
            <Chip key={r} label={r} selected={t.rootstock === r} onPress={() => set('rootstock', t.rootstock === r ? null : r)} />
          ))}
        </Row>
        <Input value={t.rootstock ?? ''} onChangeText={(v) => set('rootstock', v)} placeholder="oder frei eingeben" />
      </Field>

      <Field label="Patenschaft" hint="Name der Patin / des Paten – kann öffentlich angezeigt werden.">
        <Input value={t.sponsorship ?? ''} onChangeText={(v) => set('sponsorship', v)} placeholder="z. B. Familie Müller seit 2024" />
      </Field>

      <Field label="Notizen (intern)">
        <DictationInput value={t.notes ?? ''} onChangeText={(v) => set('notes', v)} placeholder="Zustand, Besonderheiten …" />
      </Field>

      <SectionTitle>Öffentliche Infoseite (QR-Plakette)</SectionTitle>
      <Card>
        <T muted size={font.small}>
          Steuert, was später über den QR-Code am Baum öffentlich sichtbar ist. Pflegenotizen, Erträge und Adressen sind nie öffentlich.
        </T>
        <Toggle label="Einstellungen der Fläche übernehmen" value={inheritVis} onChange={setInheritVis} />
        {(Object.keys(VISIBILITY_LABELS) as (keyof PublicVisibility)[]).map((k) => (
          <Toggle key={k} label={VISIBILITY_LABELS[k]} value={vis[k]} onChange={(v) => !inheritVis && set('visibility', { ...vis, [k]: v })} hint={inheritVis ? 'von der Fläche' : undefined} />
        ))}
      </Card>

      <Button title="Baum löschen" icon="delete-outline" variant="danger" onPress={remove} />
    </Screen>
  );
}
