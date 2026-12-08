import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { DictationInput } from '@/components/DictationInput';
import { PhotoThumb } from '@/components/domain';
import { useToast } from '@/components/Toast';
import { Button, Card, Chip, Field, Icon, Input, NumberStepper, Row, Screen, SectionTitle, T, Toggle } from '@/components/ui';
import { createGraft, createVariety, deleteGraft, getGraft, getSettings, listPhotos, listVarieties, updateGraft } from '@/db/repo';
import { PHOTO_KINDS, STATUS, STATUS_ORDER } from '@/domain/constants';
import type { DeterminationStatus, Graft, PhotoKind } from '@/domain/types';
import { formatDate, MONTHS, parseGermanDate, todayIso } from '@/lib/date';
import { goBack } from '@/lib/nav';
import { useData } from '@/lib/store';
import { askPhotoSource, capturePhoto } from '@/services/photos';
import { colors, font, radius, space } from '@/theme';

const CROWN_SECTIONS = ['Gesamte Krone', 'Nordast', 'Ostast', 'Südast', 'Westast', 'Mitte / Leitast', 'Unterer Ast', 'Oberer Ast'];
const DET_PHOTOS: PhotoKind[] = ['frucht', 'kelch', 'stiel'];

type Draft = Pick<Graft, 'variety_id' | 'working_name' | 'graft_year' | 'crown_section' | 'status' | 'determined_by' | 'determination_notes' | 'is_main'> & { determined_text: string };

export default function GraftScreen() {
  const { id: treeId, vid } = useLocalSearchParams<{ id: string; vid: string }>();
  const isNew = vid === 'new';
  const toast = useToast();
  const { data: varieties = [] } = useData(listVarieties);
  const { data: photos = [] } = useData(() => (isNew ? Promise.resolve([]) : listPhotos(treeId, { graftId: vid })), [vid]);

  const [d, setD] = useState<Draft | null>(null);
  const [search, setSearch] = useState('');
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    (async () => {
      if (isNew) {
        setD({ variety_id: null, working_name: null, graft_year: null, crown_section: null, status: 'unbestimmt', determined_by: null, determination_notes: null, is_main: 0, determined_text: '' });
        setPicking(true);
        return;
      }
      const g = await getGraft(vid);
      if (g) setD({ ...g, determined_text: g.determined_at ? formatDate(g.determined_at) : '' });
    })();
  }, [vid, isNew]);

  const variety = varieties.find((v) => v.id === d?.variety_id) ?? null;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return varieties;
    return varieties.filter((v) => v.name.toLowerCase().includes(q) || v.synonyms?.toLowerCase().includes(q));
  }, [varieties, search]);

  if (!d) return <Screen><T muted>Lädt …</T></Screen>;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD({ ...d, [k]: v });

  async function setStatus(s: DeterminationStatus) {
    if (!d) return;
    const settings = await getSettings();
    setD({
      ...d,
      status: s,
      // Bei Bestimmung Datum & Bestimmer vorbelegen
      determined_text: s !== 'unbestimmt' && !d.determined_text ? formatDate(todayIso()) : d.determined_text,
      determined_by: s !== 'unbestimmt' && !d.determined_by ? settings.userName || null : d.determined_by,
    });
  }

  async function save(): Promise<string | null> {
    if (!d) return null;
    const determined_at = d.determined_text ? parseGermanDate(d.determined_text) : null;
    if (d.determined_text && !determined_at) {
      Alert.alert('Datum', 'Bitte Datum als TT.MM.JJJJ eingeben.');
      return null;
    }
    const data = {
      variety_id: d.variety_id,
      working_name: d.working_name?.trim() || null,
      graft_year: d.graft_year,
      crown_section: d.crown_section?.trim() || null,
      status: d.status,
      determined_at,
      determined_by: d.determined_by?.trim() || null,
      determination_notes: d.determination_notes?.trim() || null,
      is_main: d.is_main,
    };
    if (isNew) return createGraft({ tree_id: treeId, ...data, is_main: d.is_main || undefined });
    await updateGraft(vid, data);
    return vid;
  }

  async function addDetPhoto(kind: PhotoKind) {
    let graftId: string | null = vid;
    if (isNew) {
      graftId = await save();
      if (!graftId) return;
      router.replace(`/tree/${treeId}/variety/${graftId}`);
    }
    askPhotoSource(async (src) => {
      const pid = await capturePhoto(src, { tree_id: treeId, graft_id: graftId, kind });
      if (pid) toast({ message: 'Foto gespeichert' });
    });
  }

  async function newVariety() {
    const name = search.trim();
    if (!name) return;
    const id = await createVariety({ name });
    setD({ ...d!, variety_id: id });
    setPicking(false);
    setSearch('');
    toast({ message: `Sorte „${name}“ angelegt` });
  }

  return (
    <Screen
      footer={
        <Button
          title="Speichern"
          icon="content-save"
          big
          onPress={async () => {
            if (await save()) goBack();
          }}
        />
      }>
      <Stack.Screen options={{ title: isNew ? 'Sorte erfassen' : 'Sorte' }} />

      {/* Sorte wählen */}
      <Field label="Sorte">
        {!picking ? (
          <Pressable onPress={() => setPicking(true)} style={styles.varietyBox} accessibilityRole="button" accessibilityLabel="Sorte wählen">
            <View style={{ flex: 1 }}>
              <T bold size={font.title}>
                {variety?.name ?? 'Unbekannt / noch offen'}
              </T>
              {variety ? (
                <T muted size={font.small}>
                  {[variety.ripening_month ? `Pflückreife ${MONTHS[variety.ripening_month - 1]}` : null, variety.eating_ripeness ? `genussreif ${variety.eating_ripeness}` : null, variety.taste].filter(Boolean).join(' · ')}
                </T>
              ) : (
                <T muted size={font.small}>Tippen, um eine Sorte zu wählen</T>
              )}
            </View>
            <Icon name="swap-horizontal" size={28} color={colors.primary} />
          </Pressable>
        ) : (
          <Card>
            <Input value={search} onChangeText={setSearch} placeholder="Sorte suchen …" autoFocus={!isNew} autoCorrect={false} />
            <Button
              title="Unbekannt lassen"
              icon="help-circle-outline"
              variant="secondary"
              onPress={() => {
                setD({ ...d, variety_id: null });
                setPicking(false);
              }}
            />
            {search.trim() && !filtered.some((v) => v.name.toLowerCase() === search.trim().toLowerCase()) ? (
              <Button title={`Neue Sorte „${search.trim()}“ anlegen`} icon="plus" variant="ghost" onPress={newVariety} />
            ) : null}
            <View style={{ gap: space.xs }}>
              {filtered.slice(0, 40).map((v) => (
                <Pressable
                  key={v.id}
                  onPress={() => {
                    setD({ ...d, variety_id: v.id });
                    setPicking(false);
                    setSearch('');
                  }}
                  style={({ pressed }) => [styles.varietyItem, v.id === d.variety_id && { borderColor: colors.primary, backgroundColor: colors.primarySoft }, pressed && { opacity: 0.6 }]}>
                  <T bold>{v.name}</T>
                  <T muted size={13} numberOfLines={1}>
                    {[v.synonyms, v.ripening_month ? MONTHS[v.ripening_month - 1] : null].filter(Boolean).join(' · ')}
                  </T>
                </Pressable>
              ))}
            </View>
          </Card>
        )}
      </Field>

      <Field label="Arbeitsname" hint="Für unbestimmte Sorten, z. B. „Roter vom Bachufer“ – erleichtert die Kommunikation mit Pomologen.">
        <Input value={d.working_name ?? ''} onChangeText={(v) => set('working_name', v)} placeholder="optional" />
      </Field>

      {/* Bestimmung */}
      <SectionTitle>Bestimmung</SectionTitle>
      <View style={styles.statusRow}>
        {STATUS_ORDER.map((s) => {
          const def = STATUS[s];
          const sel = d.status === s;
          return (
            <Pressable
              key={s}
              onPress={() => setStatus(s)}
              accessibilityRole="radio"
              accessibilityState={{ selected: sel }}
              style={({ pressed }) => [styles.statusBtn, sel && { backgroundColor: def.color, borderColor: def.color }, pressed && { opacity: 0.7 }]}>
              <Icon name={def.icon} size={30} color={sel ? '#fff' : def.color} />
              <T bold style={{ color: sel ? '#fff' : colors.text }} size={font.label}>
                {def.label}
              </T>
            </Pressable>
          );
        })}
      </View>
      {d.status !== 'unbestimmt' ? (
        <>
          <Row gap={space.sm} style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Field label="Datum">
                <Input value={d.determined_text} onChangeText={(v) => set('determined_text', v)} placeholder="TT.MM.JJJJ" keyboardType="numbers-and-punctuation" />
              </Field>
            </View>
            <View style={{ flex: 1.4 }}>
              <Field label="Bestimmt von">
                <Input value={d.determined_by ?? ''} onChangeText={(v) => set('determined_by', v)} placeholder="Name Pomologe/in" />
              </Field>
            </View>
          </Row>
        </>
      ) : null}
      <Field label="Merkmale / Begründung">
        <DictationInput value={d.determination_notes ?? ''} onChangeText={(v) => set('determination_notes', v)} placeholder="z. B. Kelch geschlossen, Stiel kurz, Fleisch gelblich …" />
      </Field>

      <Field label="Foto-Doku zur Bestimmung">
        <Row gap={space.sm} style={{ alignItems: 'flex-start' }}>
          {DET_PHOTOS.map((k) => {
            const def = PHOTO_KINDS.find((p) => p.value === k)!;
            const latest = photos.find((p) => p.kind === k);
            return (
              <View key={k} style={{ flex: 1, gap: space.xs, alignItems: 'center' }}>
                {latest ? (
                  <PhotoThumb photo={latest} size={100} onPress={() => router.push(`/tree/${treeId}/photos?open=${latest.id}`)} />
                ) : (
                  <Pressable onPress={() => addDetPhoto(k)} style={styles.photoSlot} accessibilityRole="button" accessibilityLabel={`${def.label} fotografieren`}>
                    <Icon name={def.icon} size={34} color={colors.textMuted} />
                    <Icon name="camera-plus" size={22} color={colors.primary} />
                  </Pressable>
                )}
                <T bold size={font.small}>
                  {def.label}
                </T>
                {latest ? <Button title="Neu" icon="camera" variant="ghost" compact onPress={() => addDetPhoto(k)} /> : null}
              </View>
            );
          })}
        </Row>
      </Field>

      {/* Veredelung */}
      <SectionTitle>Veredelung</SectionTitle>
      <Toggle label="Hauptsorte (Stammsorte)" value={!!d.is_main} onChange={(v) => set('is_main', v ? 1 : 0)} />
      <Field label="Kronenbereich" hint="Bei Mehrsortenbäumen: wo sitzt diese Sorte?">
        <Row wrap gap={space.sm}>
          {CROWN_SECTIONS.map((c) => (
            <Chip key={c} label={c} selected={d.crown_section === c} onPress={() => set('crown_section', d.crown_section === c ? null : c)} />
          ))}
        </Row>
        <Input value={d.crown_section ?? ''} onChangeText={(v) => set('crown_section', v)} placeholder="oder frei, z. B. „2. Ast links über Weg“" />
      </Field>
      <Field label="Veredelungsjahr">
        <NumberStepper value={d.graft_year} onChange={(v) => set('graft_year', v == null ? null : Math.round(v))} min={1850} max={new Date().getFullYear()} start={new Date().getFullYear()} placeholder="unbekannt" />
      </Field>

      {!isNew ? (
        <Button
          title="Sorte vom Baum entfernen"
          icon="delete-outline"
          variant="danger"
          onPress={() =>
            Alert.alert('Sorte entfernen?', undefined, [
              { text: 'Abbrechen', style: 'cancel' },
              {
                text: 'Entfernen',
                style: 'destructive',
                onPress: async () => {
                  await deleteGraft(vid);
                  goBack();
                },
              },
            ])
          }
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  varietyBox: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 2, borderColor: colors.text, padding: space.lg, minHeight: 72 },
  varietyItem: { borderWidth: 2, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm, minHeight: 56, justifyContent: 'center', backgroundColor: colors.surface },
  statusRow: { flexDirection: 'row', gap: space.sm },
  statusBtn: { flex: 1, minHeight: 88, borderRadius: radius.md, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 4 },
  photoSlot: { width: 100, height: 100, borderRadius: radius.sm, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
});
