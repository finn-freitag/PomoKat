import { Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';

import { Sheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { Badge, Button, Card, ChoiceGroup, Field, Input, Row, T } from '@/components/ui';
import { createVariety, listVarieties, updateVariety } from '@/db/repo';
import type { Variety } from '@/domain/types';
import { MONTHS, MONTHS_SHORT } from '@/lib/date';
import { useData } from '@/lib/store';
import { colors, font, space } from '@/theme';

type Draft = { id?: string; name: string; synonyms: string; ripening_month: number | null; eating_ripeness: string; taste: string; usage: string };

const empty: Draft = { name: '', synonyms: '', ripening_month: null, eating_ripeness: '', taste: '', usage: '' };

export default function VarietiesScreen() {
  const toast = useToast();
  const { data: varieties = [] } = useData(listVarieties);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Draft | null>(null);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? varieties.filter((v) => v.name.toLowerCase().includes(s) || v.synonyms?.toLowerCase().includes(s)) : varieties;
  }, [varieties, q]);

  const open = (v?: Variety) =>
    setEdit(
      v
        ? { id: v.id, name: v.name, synonyms: v.synonyms ?? '', ripening_month: v.ripening_month, eating_ripeness: v.eating_ripeness ?? '', taste: v.taste ?? '', usage: v.usage ?? '' }
        : { ...empty, name: q.trim() },
    );

  async function save() {
    if (!edit || !edit.name.trim()) return;
    const data = {
      name: edit.name.trim(),
      synonyms: edit.synonyms.trim() || null,
      ripening_month: edit.ripening_month,
      eating_ripeness: edit.eating_ripeness.trim() || null,
      taste: edit.taste.trim() || null,
      usage: edit.usage.trim() || null,
    };
    if (edit.id) await updateVariety(edit.id, data);
    else await createVariety(data);
    toast({ message: `Sorte „${data.name}“ gespeichert` });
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
              {[v.eating_ripeness ? `genussreif ${v.eating_ripeness}` : null, v.taste, v.usage].filter(Boolean).join(' · ') || (v.is_custom ? 'Eigene Sorte' : '')}
            </T>
          </Card>
        )}
      />
      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Sorte bearbeiten' : 'Neue Sorte'}>
        {edit ? (
          <>
            <Field label="Name">
              <Input value={edit.name} onChangeText={(v) => setEdit({ ...edit, name: v })} />
            </Field>
            <Field label="Synonyme">
              <Input value={edit.synonyms} onChangeText={(v) => setEdit({ ...edit, synonyms: v })} placeholder="kommagetrennt" />
            </Field>
            <Field label="Pflückreife">
              <ChoiceGroup options={MONTHS.slice(6, 11).map((m, i) => ({ value: i + 7, label: m }))} value={edit.ripening_month} onChange={(v) => setEdit({ ...edit, ripening_month: v })} allowDeselect />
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
            <Button title="Speichern" icon="check-bold" big onPress={save} disabled={!edit.name.trim()} />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
