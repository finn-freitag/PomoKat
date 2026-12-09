import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { DictationInput } from '@/components/DictationInput';
import { Button, Card, Chip, ChoiceGroup, Field, Input, NumberStepper, Row, Screen, SectionTitle, T, Toggle } from '@/components/ui';
import { VisibilityEditor } from '@/components/VisibilityEditor';
import { deleteTree, getAccountVisibility, getMeadow, getSettings, getTree, listMeadows, updateTree } from '@/db/repo';
import { ReadOnlyNotice } from '@/components/ReadOnlyNotice';
import { CARE_STATES, CROWN_FORMS, rootstocksFor, SELF_PICK_LABEL, SELF_PICK_TREE_OPTIONS, SPECIES, STEM_FORMS, TREE_STATUSES, VITALITY } from '@/domain/constants';
import { DamageEditor, DateInput, HabitatEditor, MeasureFields } from '@/components/TreeCondition';
import { canEdit, isOwnerOrLocal, type CareState, type CrownForm, type Species, type StemForm, type Tree, type TreeStatus, type VisibilityOverride } from '@/domain/types';
import { isValidIsoDate, resolveVisibility } from '@pomokat/shared';

import { goBack } from '@/lib/nav';
import { useData } from '@/lib/store';
import { font, space } from '@/theme';

/** Datumseingabe nur übernehmen, wenn gültig (der Server würde sonst die ganze Änderung ablehnen). */
const dateOrNull = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s.trim()) && isValidIsoDate(s.trim()) ? s.trim() : null);

export default function TreeEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: meadows = [] } = useData(listMeadows);
  const { data: settings } = useData(getSettings);
  const [t, setT] = useState<Tree | null>(null);
  const [accountVis, setAccountVis] = useState<VisibilityOverride>(null);

  useEffect(() => {
    getTree(id).then(setT);
    getAccountVisibility().then(setAccountVis);
  }, [id]);

  const meadowId = t?.meadow_id ?? null;
  const { data: meadow } = useData(() => (meadowId ? getMeadow(meadowId) : Promise.resolve(null)), [meadowId]);
  const parentVis = resolveVisibility(accountVis, meadow?.visibility ?? null);

  if (!t) return <Screen><T muted>Lädt …</T></Screen>;
  if (!canEdit(t)) return <ReadOnlyNotice />;

  const set = <K extends keyof Tree>(k: K, v: Tree[K]) => setT({ ...t, [k]: v });
  // Lokale Zeilen (owner_id null) gehören dem angemeldeten Konto
  const own = (o: string | null) => o ?? (settings?.accountId || null);
  const owner = isOwnerOrLocal(t);
  const pick = t.self_pick == null ? 'inherit' : t.self_pick ? 'yes' : 'no';

  async function save() {
    if (!t) return;
    await updateTree(id, {
      label: t.label?.trim() || null,
      meadow_id: t.meadow_id,
      planting_year: t.planting_year,
      stem_form: t.stem_form,
      crown_form: t.crown_form,
      rootstock: t.rootstock?.trim() || null,
      notes: t.notes?.trim() || null,
      sponsorship: t.sponsorship?.trim() || null,
      self_pick: t.self_pick,
      species: t.species,
      tree_status: t.tree_status,
      status_date: t.tree_status === 'lebend' ? null : dateOrNull(t.status_date),
      vitality: t.vitality,
      care_state: t.care_state,
      trunk_circumference_cm: t.trunk_circumference_cm,
      trunk_height_cm: t.trunk_height_cm,
      tree_height_m: t.tree_height_m,
      crown_diameter_m: t.crown_diameter_m,
      measured_at: dateOrNull(t.measured_at),
      planting_year_estimated: t.planting_year != null && t.planting_year_estimated ? 1 : 0,
      damages: t.damages,
      habitat: t.habitat,
      ...(owner ? { visibility: t.visibility } : {}),
    });
    goBack();
  }

  function remove() {
    Alert.alert('Baum endgültig löschen?', 'Der Baum wird mit allen Sorten, Einträgen und Fotos entfernt.\n\nTipp: Abgestorbene oder gefällte Bäume besser unter „Zustand“ als abgegangen markieren – dann bleibt die Historie erhalten.', [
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

      <Field label="Obstart" hint="Wird beim Zuordnen einer Sorte anderer Art automatisch angepasst.">
        <ChoiceGroup options={SPECIES.map((sp) => ({ value: sp.value, label: sp.label, icon: sp.icon }))} value={t.species} onChange={(v) => v && set('species', v as Species)} />
      </Field>

      <Field label="Fläche">
        <ChoiceGroup options={meadows.filter((m) => own(m.owner_id) === own(t.owner_id) && canEdit(m)).map((m) => ({ value: m.id, label: m.name }))} value={t.meadow_id} onChange={(v) => set('meadow_id', v)} allowDeselect />
        {!meadows.length ? <T muted size={font.small}>Noch keine Flächen angelegt.</T> : null}
      </Field>

      <Field label="Pflanzjahr" hint="Bei Altbäumen geschätzt – lieber ungefähr als gar nicht.">
        <NumberStepper value={t.planting_year} onChange={(v) => set('planting_year', v == null ? null : Math.round(v))} min={1800} max={year} start={year} placeholder="unbekannt" />
        <Row wrap gap={space.sm}>
          {[year, year - 1, year - 5, year - 10].map((y) => (
            <Chip key={y} label={String(y)} selected={t.planting_year === y} onPress={() => set('planting_year', y)} />
          ))}
        </Row>
        <Toggle label="Pflanzjahr geschätzt" hint="z. B. aus dem Stammumfang" value={!!t.planting_year_estimated} onChange={(v) => set('planting_year_estimated', v ? 1 : 0)} />
      </Field>

      <Field label="Stammform" hint={STEM_FORMS.find((s) => s.value === t.stem_form)?.hint || 'Stammhöhe bis zum ersten Leitast'}>
        <ChoiceGroup
          options={STEM_FORMS.filter((s) => !s.legacy || s.value === t.stem_form).map((s) => ({ value: s.value, label: s.label }))}
          value={t.stem_form}
          onChange={(v) => set('stem_form', v as StemForm | null)}
          allowDeselect
        />
      </Field>

      <Field label="Kronenform" hint={CROWN_FORMS.find((c) => c.value === t.crown_form)?.hint || 'optional – Erziehungsform der Krone'}>
        <ChoiceGroup options={CROWN_FORMS.map((c) => ({ value: c.value, label: c.label }))} value={t.crown_form} onChange={(v) => set('crown_form', v as CrownForm | null)} allowDeselect />
      </Field>

      <Field label="Unterlage">
        <Row wrap gap={space.sm}>
          {rootstocksFor(t.species).map((r) => (
            <Chip key={r} label={r} selected={t.rootstock === r} onPress={() => set('rootstock', t.rootstock === r ? null : r)} />
          ))}
        </Row>
        <Input value={t.rootstock ?? ''} onChangeText={(v) => set('rootstock', v)} placeholder="oder frei eingeben" />
      </Field>

      <SectionTitle>Zustand</SectionTitle>
      <Card>
        <Field label="Status" hint={TREE_STATUSES.find((x) => x.value === t.tree_status)?.hint || 'Abgegangene Bäume bleiben mit ihrer Historie erhalten statt gelöscht zu werden.'}>
          <ChoiceGroup
            options={TREE_STATUSES.map((x) => ({ value: x.value, label: x.label }))}
            value={t.tree_status}
            onChange={(v) => v && setT({ ...t, tree_status: v as TreeStatus, status_date: v === 'lebend' ? null : (t.status_date ?? new Date().toISOString().slice(0, 10)) })}
          />
        </Field>
        {t.tree_status !== 'lebend' ? (
          <DateInput label="Seit / Datum des Abgangs" value={t.status_date} onChange={(v) => set('status_date', v)} />
        ) : null}
        <Field label="Vitalität" hint={VITALITY.find((x) => x.value === t.vitality)?.hint || 'vereinfacht nach Roloff'}>
          <ChoiceGroup options={VITALITY.map((x) => ({ value: x.value, label: `${x.value} · ${x.label}` }))} value={t.vitality} onChange={(v) => set('vitality', v as Tree['vitality'])} allowDeselect />
        </Field>
        <Field label="Pflegezustand" hint={CARE_STATES.find((x) => x.value === t.care_state)?.hint}>
          <ChoiceGroup options={CARE_STATES.map((x) => ({ value: x.value, label: x.label }))} value={t.care_state} onChange={(v) => set('care_state', v as CareState | null)} allowDeselect />
        </Field>
      </Card>

      <SectionTitle>Maße (Baumkataster)</SectionTitle>
      <Card>
        <MeasureFields value={t} onChange={(patch) => setT({ ...t, ...patch })} />
      </Card>

      <SectionTitle>Schäden & Krankheiten</SectionTitle>
      <Card>
        <DamageEditor value={t.damages} onChange={(v) => set('damages', v)} />
      </Card>

      <SectionTitle>Habitatmerkmale</SectionTitle>
      <Card>
        <HabitatEditor value={t.habitat} onChange={(v) => set('habitat', v)} />
      </Card>

      <Field label="Patenschaft" hint="Name der Patin / des Paten – kann öffentlich angezeigt werden.">
        <Input value={t.sponsorship ?? ''} onChangeText={(v) => set('sponsorship', v)} placeholder="z. B. Familie Müller seit 2024" />
      </Field>

      <Field label="Notizen (intern)">
        <DictationInput value={t.notes ?? ''} onChangeText={(v) => set('notes', v)} placeholder="Zustand, Besonderheiten …" />
      </Field>

      <SectionTitle>{SELF_PICK_LABEL}</SectionTitle>
      <Card>
        <ChoiceGroup options={SELF_PICK_TREE_OPTIONS} value={pick} onChange={(v) => set('self_pick', v === 'yes' ? 1 : v === 'no' ? 0 : null)} />
        <T muted size={font.small}>
          „Wie Fläche“: {meadow ? (meadow.self_pick ? 'auf dieser Fläche erlaubt' : 'auf dieser Fläche nicht erlaubt') : 'ohne Fläche nicht erlaubt'}.
        </T>
      </Card>

      <SectionTitle>Öffentliche Infoseite (QR-Plakette)</SectionTitle>
      <Card>
        {owner ? (
          <VisibilityEditor value={t.visibility} parent={parentVis} onChange={(v) => set('visibility', v)} inheritLabel="Einstellungen der Fläche übernehmen" />
        ) : (
          <T muted>Geteilt von {t.owner_name ?? 'einem anderen Nutzer'} – die Sichtbarkeit kann nur der Eigentümer ändern.</T>
        )}
      </Card>

      {owner ? <Button title="Baum löschen" icon="delete-outline" variant="danger" onPress={remove} /> : null}
    </Screen>
  );
}
