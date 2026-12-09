import { Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';

import { Sheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { Badge, Button, Card, Chip, ChoiceGroup, Field, Input, KeyValue, Row, T } from '@/components/ui';
import { BLOOM_TIMES, bloomLabel, PLOIDY, ploidyLabel, SPECIES, speciesDef } from '@/domain/constants';
import { canEditVariety, createVariety, getSettings, listVarieties, updateVariety } from '@/db/repo';
import { isBuiltinVarietyId, matchesSearch, matchesSpecies, speciesCounts, type Species, type SpeciesFilter } from '@pomokat/shared';
import type { Variety } from '@/domain/types';
import { MONTHS, MONTHS_SHORT } from '@/lib/date';
import { useData } from '@/lib/store';
import { colors, font, space } from '@/theme';

type Draft = { id?: string; readOnly?: boolean; name: string; synonyms: string; ripening_month: number | null; eating_ripeness: string; taste: string; usage: string; species: Species; notes: string; bloom: string | null; ploidy: number | null };

const empty: Draft = { name: '', synonyms: '', ripening_month: null, eating_ripeness: '', taste: '', usage: '', species: 'apfel', notes: '', bloom: null, ploidy: null };

export default function VarietiesScreen() {
  const toast = useToast();
  const { data: varieties = [] } = useData(listVarieties);
  const { data: settings } = useData(getSettings);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Draft | null>(null);

  const [species, setSpecies] = useState<SpeciesFilter>('all');
  const counts = useMemo(() => speciesCounts(varieties), [varieties]);
  const shown = useMemo(() => varieties.filter((v) => matchesSpecies(v, species) && matchesSearch(q, v.name, v.synonyms, v.notes)), [varieties, q, species]);

  const open = (v?: Variety) =>
    setEdit(
      v
        ? { id: v.id, readOnly: !canEditVariety(v, settings?.accountId ?? ''), name: v.name, synonyms: v.synonyms ?? '', ripening_month: v.ripening_month, eating_ripeness: v.eating_ripeness ?? '', taste: v.taste ?? '', usage: v.usage ?? '', species: (v.species || 'apfel') as Species, notes: v.notes ?? '', bloom: v.bloom ?? null, ploidy: v.ploidy ?? null }
        : { ...empty, name: q.trim(), species: species === 'all' ? 'apfel' : species },
    );

  async function save() {
    if (!edit || edit.readOnly || !edit.name.trim()) return;
    const data = {
      name: edit.name.trim(),
      synonyms: edit.synonyms.trim() || null,
      ripening_month: edit.ripening_month,
      eating_ripeness: edit.eating_ripeness.trim() || null,
      taste: edit.taste.trim() || null,
      usage: edit.usage.trim() || null,
      species: edit.species,
      notes: edit.notes.trim() || null,
      bloom: (edit.bloom as Variety['bloom']) ?? null,
      ploidy: edit.ploidy,
    };
    const ok = edit.id ? await updateVariety(edit.id, data) : (await createVariety(data), true);
    toast({ message: ok ? `Sorte „${data.name}“ gespeichert` : 'Diese Sorte ist schreibgeschützt.' });
    setEdit(null);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen options={{ title: 'Sortenkatalog' }} />
      <FlatList
        data={shown}
        keyExtractor={(v) => v.id}
        contentContainerStyle={{ padding: space.lg, gap: space.sm, paddingBottom: 80 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: space.md, marginBottom: space.sm }}>
            <Row wrap gap={space.sm}>
              <Chip label={`Alle (${varieties.length})`} selected={species === 'all'} onPress={() => setSpecies('all')} />
              {counts.map((c) => (
                <Chip key={c.species} label={`${speciesDef(c.species).label} (${c.count})`} selected={species === c.species} onPress={() => setSpecies(species === c.species ? 'all' : c.species)} />
              ))}
            </Row>
            <Input value={q} onChangeText={setQ} placeholder="Sorte suchen …" autoCorrect={false} />
            <Button title="Eigene Sorte anlegen" icon="plus" onPress={() => open()} />
          </View>
        }
        renderItem={({ item: v }) => (
          <Card onPress={() => open(v)}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T bold style={{ flex: 1 }}>
                {v.name}
              </T>
              {v.ripening_month ? <Badge label={`Pflücken: ${MONTHS_SHORT[v.ripening_month - 1]}`} color={colors.accent} bg={colors.accentSoft} /> : null}
            </Row>
            <T muted size={font.small} numberOfLines={2}>
              {[species === 'all' && v.species !== 'apfel' ? speciesDef(v.species).label : null, v.eating_ripeness ? `genussreif ${v.eating_ripeness}` : null, v.taste, v.usage].filter(Boolean).join(' · ') || (v.is_custom ? 'Eigene Sorte' : '')}
            </T>
          </Card>
        )}
      />
      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit?.readOnly ? (edit.name || 'Sorte') : edit?.id ? 'Sorte bearbeiten' : 'Neue Sorte'}>
        {edit?.readOnly ? (
          <>
            <T muted>{isBuiltinVarietyId(edit.id) ? 'Mitgelieferte Sorte – schreibgeschützt.' : 'Sorte eines anderen Kontos – nur lesbar.'}</T>
            <Card>
              <KeyValue k="Obstart" v={speciesDef(edit.species).label} />
              {edit.synonyms ? <KeyValue k="Synonyme" v={edit.synonyms} /> : null}
              <KeyValue k="Pflückreife" v={edit.ripening_month ? MONTHS[edit.ripening_month - 1] : '–'} />
              <KeyValue k="Genussreife" v={edit.eating_ripeness || '–'} />
              <KeyValue k="Geschmack" v={edit.taste || '–'} />
              <KeyValue k="Verwendung" v={edit.usage || '–'} />
              {edit.bloom ? <KeyValue k="Blütezeit" v={bloomLabel(edit.bloom)} /> : null}
              {edit.ploidy ? <KeyValue k="Ploidie" v={`${ploidyLabel(edit.ploidy)}${edit.ploidy === 3 ? ' (kein Befruchter)' : ''}`} /> : null}
              {edit.notes ? <KeyValue k="Hinweis" v={edit.notes} /> : null}
            </Card>
          </>
        ) : edit ? (
          <>
            <Field label="Obstart">
              <ChoiceGroup options={SPECIES.map((sp) => ({ value: sp.value, label: sp.label }))} value={edit.species} onChange={(v) => v && setEdit({ ...edit, species: v })} />
            </Field>
            <Field label="Name">
              <Input value={edit.name} onChangeText={(v) => setEdit({ ...edit, name: v })} />
            </Field>
            <Field label="Synonyme">
              <Input value={edit.synonyms} onChangeText={(v) => setEdit({ ...edit, synonyms: v })} placeholder="kommagetrennt" />
            </Field>
            <Field label="Pflückreife">
              <ChoiceGroup options={MONTHS_SHORT.map((m, i) => ({ value: i + 1, label: m }))} value={edit.ripening_month} onChange={(v) => setEdit({ ...edit, ripening_month: v })} allowDeselect />
            </Field>
            <Field label="Genussreife">
              <Input value={edit.eating_ripeness} onChangeText={(v) => setEdit({ ...edit, eating_ripeness: v })} placeholder="z. B. Nov–Feb" />
            </Field>
            <Field label="Geschmack">
              <Input value={edit.taste} onChangeText={(v) => setEdit({ ...edit, taste: v })} placeholder="z. B. süßsäuerlich, würzig" />
            </Field>
            <Field label="Verwendung">
              <Input value={edit.usage} onChangeText={(v) => setEdit({ ...edit, usage: v })} placeholder="Tafel, Most, Küche …" />
            </Field>
            <Field label="Blütezeit">
              <ChoiceGroup options={BLOOM_TIMES.map((b) => ({ value: b.value, label: b.label }))} value={edit.bloom} onChange={(v) => setEdit({ ...edit, bloom: v })} allowDeselect />
            </Field>
            <Field label="Ploidie" hint="Triploide Sorten taugen nicht als Befruchter.">
              <ChoiceGroup options={PLOIDY.map((p) => ({ value: p.value, label: p.label }))} value={edit.ploidy} onChange={(v) => setEdit({ ...edit, ploidy: v })} allowDeselect />
            </Field>
            <Field label="Notizen" hint="z. B. Herkunft, Inhaltsstoffe, Reife in Kirschwochen">
              <Input value={edit.notes} onChangeText={(v) => setEdit({ ...edit, notes: v })} multiline />
            </Field>
            <Button title="Speichern" icon="check-bold" big onPress={save} disabled={!edit.name.trim()} />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
