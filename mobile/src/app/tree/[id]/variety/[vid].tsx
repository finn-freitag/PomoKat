import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { DeterminationHistory } from '@/components/DeterminationHistory';
import { DictationInput } from '@/components/DictationInput';
import { PhotoThumb } from '@/components/domain';
import { useToast } from '@/components/Toast';
import { ReadOnlyNotice } from '@/components/ReadOnlyNotice';
import { Button, Card, Chip, Field, Icon, Input, KeyValue, NumberStepper, Row, Screen, SectionTitle, T, Toggle } from '@/components/ui';
import { createGraft, createVariety, deleteGraft, getGraft, getSettings, getTreeSummary, listPhotos, listVarieties, saveDetermination, updateGraft } from '@/db/repo';
import { DETERMINATION_PHOTO_KINDS, PHOTO_KINDS, SPECIES, speciesDef, STATUS, STATUS_ORDER, statusDef } from '@/domain/constants';
import { canEdit, type DeterminationStatus, type Graft, type PhotoKind } from '@/domain/types';
import { matchesSearch, matchesSpecies, type SpeciesFilter } from '@pomokat/shared';
import { formatDate, MONTHS, parseGermanDate, todayIso } from '@/lib/date';
import { goBack } from '@/lib/nav';
import { useData } from '@/lib/store';
import { askPhotoSource, capturePhotos } from '@/services/photos';
import { colors, font, radius, space } from '@/theme';

const CROWN_SECTIONS = ['Gesamte Krone', 'Nordast', 'Ostast', 'Südast', 'Westast', 'Mitte / Leitast', 'Unterer Ast', 'Oberer Ast'];
const DET_PHOTOS: PhotoKind[] = DETERMINATION_PHOTO_KINDS.map((k) => k.value);

type Draft = Pick<Graft, 'variety_id' | 'working_name' | 'graft_year' | 'crown_section' | 'status' | 'determined_by' | 'determination_notes' | 'is_main'> & { determined_text: string };

export default function GraftScreen() {
  const { id: treeId, vid } = useLocalSearchParams<{ id: string; vid: string }>();
  const isNew = vid === 'new';
  const toast = useToast();
  const { data: varieties = [] } = useData(listVarieties);
  const { data: photos = [] } = useData(() => (isNew ? Promise.resolve([]) : listPhotos(treeId, { graftId: vid })), [vid]);
  const { data: tree } = useData(() => getTreeSummary(treeId), [treeId]);

  const [d, setD] = useState<Draft | null>(null);
  // Zuletzt geladener Stand: Beim Speichern nur Felder senden, die im Formular geändert wurden
  // (Status/Sorte können sich inzwischen über die Bestimmungshistorie geändert haben)
  const [orig, setOrig] = useState<Draft | null>(null);
  const [search, setSearch] = useState('');
  const [picking, setPicking] = useState(false);
  // Sortenauswahl zunächst auf die Obstart des Baums beschränkt
  const [speciesFilter, setSpeciesFilter] = useState<SpeciesFilter | null>(null);
  const treeSpecies = tree?.species ?? 'apfel';
  const species: SpeciesFilter = speciesFilter ?? treeSpecies;

  useEffect(() => {
    (async () => {
      if (isNew) {
        setD({ variety_id: null, working_name: null, graft_year: null, crown_section: null, status: 'unbestimmt', determined_by: null, determination_notes: null, is_main: 0, determined_text: '' });
        setPicking(true);
        return;
      }
      const g = await getGraft(vid);
      if (g) {
        const draft = { ...g, determined_text: g.determined_at ? formatDate(g.determined_at) : '' };
        setD(draft);
        setOrig(draft);
      }
    })();
  }, [vid, isNew]);

  const variety = varieties.find((v) => v.id === d?.variety_id) ?? null;
  const filtered = useMemo(() => {
    const pool = varieties.filter((v) => matchesSpecies(v, species));
    if (!search.trim()) return pool;
    return pool.filter((v) => matchesSearch(search, v.name, v.synonyms));
  }, [varieties, search, species]);

  if (!d) return <Screen><T muted>Lädt …</T></Screen>;
  // Freigabe „nur lesen“: Ansicht ohne Bearbeitungselemente (Änderungen würde der Server verwerfen)
  if (tree && !canEdit(tree)) {
    if (isNew) return <ReadOnlyNotice />;
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Sorte' }} />
        <T muted>Nur Lesezugriff</T>
        <Card>
          <KeyValue k="Sorte" v={variety?.name ?? 'Unbekannt / noch offen'} />
          {d.working_name ? <KeyValue k="Arbeitsname" v={d.working_name} /> : null}
          <KeyValue k="Status" v={statusDef(d.status).label} />
          {d.is_main ? <KeyValue k="Hauptsorte" v="ja" /> : null}
          {d.crown_section ? <KeyValue k="Kronenbereich" v={d.crown_section} /> : null}
          {d.graft_year ? <KeyValue k="Veredelungsjahr" v={String(d.graft_year)} /> : null}
        </Card>
        <DeterminationHistory graftId={vid} varieties={varieties} editable={false} currentVarietyId={d.variety_id} />
        {photos.length ? (
          <Row wrap gap={space.sm}>
            {photos.map((p) => (
              <PhotoThumb key={p.id} photo={p} size={100} onPress={() => router.push(`/tree/${treeId}/photos?open=${p.id}`)} />
            ))}
          </Row>
        ) : null}
      </Screen>
    );
  }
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
    // „unbestimmt“: kein Bestimmungsdatum und kein Bestimmer (Felder sind dann ausgeblendet)
    const undetermined = d.status === 'unbestimmt';
    const determined_at = !undetermined && d.determined_text ? parseGermanDate(d.determined_text) : null;
    if (!undetermined && d.determined_text && !determined_at) {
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
      determined_by: undetermined ? null : d.determined_by?.trim() || null,
      determination_notes: d.determination_notes?.trim() || null,
      is_main: d.is_main,
    };
    if (isNew) {
      const gid = await createGraft({ tree_id: treeId, ...data, is_main: d.is_main || undefined });
      // Erste Bestimmung in die Historie übernehmen
      if (!undetermined || data.determined_by || data.determination_notes) {
        await saveDetermination(null, gid, {
          date: determined_at ?? todayIso(),
          determined_by: data.determined_by,
          status: d.status,
          variety_id: undetermined ? null : d.variety_id,
          method: null,
          sample_count: null,
          notes: data.determination_notes,
        });
      }
      return gid;
    }
    // Bestehende Sorte: Bestimmung läuft über die Historie; nur geänderte Formularfelder speichern
    const patch: Partial<Graft> = {};
    for (const k of ['variety_id', 'working_name', 'graft_year', 'crown_section', 'is_main'] as const) {
      if ((data[k] ?? null) !== ((orig?.[k] as unknown) ?? null)) (patch as Record<string, unknown>)[k] = data[k];
    }
    if (Object.keys(patch).length) await updateGraft(vid, patch);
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
      const ids = await capturePhotos(src, { tree_id: treeId, graft_id: graftId, kind });
      if (ids.length) toast({ message: ids.length === 1 ? 'Foto gespeichert' : `${ids.length} Fotos gespeichert` });
    });
  }

  async function newVariety() {
    const name = search.trim();
    if (!name) return;
    const id = await createVariety({ name, species: species === 'all' ? treeSpecies : species });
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
                  {[variety.species !== treeSpecies ? speciesDef(variety.species).label : null, variety.ripening_month ? `Pflückreife ${MONTHS[variety.ripening_month - 1]}` : null, variety.eating_ripeness ? `genussreif ${variety.eating_ripeness}` : null, variety.taste].filter(Boolean).join(' · ')}
                </T>
              ) : null}
              {variety?.notes ? (
                <T muted size={font.small}>
                  {variety.notes}
                </T>
              ) : null}
              {!variety ? <T muted size={font.small}>Tippen, um eine Sorte zu wählen</T> : null}
            </View>
            <Icon name="swap-horizontal" size={28} color={colors.primary} />
          </Pressable>
        ) : (
          <Card>
            <Row wrap gap={space.sm}>
              {SPECIES.filter((sp) => sp.value === treeSpecies || varieties.some((v) => v.species === sp.value)).map((sp) => (
                <Chip key={sp.value} label={sp.label} icon={sp.icon} selected={species === sp.value} onPress={() => setSpeciesFilter(sp.value)} />
              ))}
              <Chip label="Alle" selected={species === 'all'} onPress={() => setSpeciesFilter('all')} />
            </Row>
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

      {/* Bestimmung: bei bestehenden Sorten als Historie, bei neuen als erste Bestimmung */}
      {!isNew ? <DeterminationHistory graftId={vid} varieties={varieties} editable currentVarietyId={d.variety_id} /> : null}
      {isNew ? <SectionTitle>Bestimmung</SectionTitle> : null}
      {isNew ? (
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
              <T bold style={{ color: sel ? '#fff' : colors.text, textAlign: 'center' }} size={font.small}>
                {def.label}
              </T>
            </Pressable>
          );
        })}
      </View>
      ) : null}
      {isNew && d.status !== 'unbestimmt' ? (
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
      {isNew ? (
        <Field label="Merkmale / Begründung">
          <DictationInput value={d.determination_notes ?? ''} onChangeText={(v) => set('determination_notes', v)} placeholder="z. B. Kelch geschlossen, Stiel kurz, Fleisch gelblich …" />
        </Field>
      ) : null}

      <Field label="Foto-Doku zur Bestimmung" hint="Der Längsschnitt (durch Stiel und Kelch) ist das wichtigste Bestimmungsfoto.">
        <Row wrap gap={space.sm} style={{ alignItems: 'flex-start' }}>
          {DET_PHOTOS.map((k) => {
            const def = PHOTO_KINDS.find((p) => p.value === k)!;
            const latest = photos.find((p) => p.kind === k);
            return (
              <View key={k} style={{ width: 104, gap: space.xs, alignItems: 'center' }}>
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
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  statusBtn: { flexGrow: 1, flexBasis: '30%', minHeight: 88, paddingHorizontal: 4, borderRadius: radius.md, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 4 },
  photoSlot: { width: 100, height: 100, borderRadius: radius.sm, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
});
