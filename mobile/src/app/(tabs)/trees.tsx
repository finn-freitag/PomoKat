import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';

import { TreeRow } from '@/components/domain';
import { Button, Chip, EmptyState, Input, Row, T } from '@/components/ui';
import { createTree, listTreeSummaries } from '@/db/repo';
import type { TreeSummary } from '@/domain/types';
import { MONTHS_SHORT } from '@/lib/date';
import { useData } from '@/lib/store';
import { colors, font, space } from '@/theme';

type Filter = 'all' | 'undetermined' | 'notCut3' | 'noPosition' | 'noVariety' | 'selfPick' | 'shared';

const FILTERS: { value: Filter; label: string; test: (t: TreeSummary) => boolean }[] = [
  { value: 'all', label: 'Alle', test: () => true },
  { value: 'undetermined', label: 'Bestimmung offen', test: (t) => t.worst_status === 'unbestimmt' || t.worst_status === 'verdacht' },
  {
    value: 'notCut3',
    label: '> 3 Jahre ohne Schnitt',
    test: (t) => !t.last_cut || Date.now() - new Date(t.last_cut).getTime() > 3 * 365.25 * 86400000,
  },
  { value: 'noVariety', label: 'Ohne Sorte', test: (t) => t.graft_count === 0 },
  { value: 'noPosition', label: 'Ohne Position', test: (t) => t.lat == null },
  { value: 'selfPick', label: 'Selbstpflücken', test: (t) => t.pick_allowed },
  { value: 'shared', label: 'Geteilt mit mir', test: (t) => t.role === 'read' || t.role === 'edit' },
];

export default function TreesScreen() {
  const { data: trees = [], loading } = useData(() => listTreeSummaries());
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [month, setMonth] = useState<number | null>(null);

  const shown = useMemo(() => {
    const f = FILTERS.find((x) => x.value === filter)!;
    const s = q.trim().toLowerCase();
    return trees.filter(
      (t) =>
        f.test(t) &&
        (month == null || t.ripening_months.includes(month)) &&
        (!s || [t.label, t.varieties, t.meadow_name, t.short_id, t.notes].some((v) => v?.toLowerCase().includes(s))),
    );
  }, [trees, q, filter, month]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        data={shown}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ padding: space.lg, gap: space.sm, paddingBottom: 120 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: space.md, marginBottom: space.sm }}>
            <Input value={q} onChangeText={setQ} placeholder="Suchen: Nummer, Sorte, Fläche, ID …" autoCorrect={false} clearButtonMode="while-editing" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
              {FILTERS.map((f) => (
                <Chip key={f.value} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
              ))}
            </ScrollView>
            <View style={{ gap: space.xs }}>
              <T muted size={font.small}>
                Pflückreife im Monat
              </T>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                {[7, 8, 9, 10, 11].map((m) => (
                  <Chip key={m} label={MONTHS_SHORT[m - 1]} selected={month === m} onPress={() => setMonth(month === m ? null : m)} color={colors.accent} />
                ))}
              </ScrollView>
            </View>
            <Row style={{ justifyContent: 'space-between' }}>
              <T muted>
                {shown.length} von {trees.length} Bäumen
              </T>
              <Button
                title="Baum ohne Karte"
                icon="plus"
                variant="ghost"
                compact
                onPress={async () => {
                  const id = await createTree({});
                  router.push(`/tree/${id}?isNew=1`);
                }}
              />
            </Row>
          </View>
        }
        ListEmptyComponent={
          loading ? undefined : (
            <EmptyState
              icon="tree-outline"
              title={trees.length ? 'Keine Treffer' : 'Noch keine Bäume'}
              text={trees.length ? 'Filter oder Suche anpassen.' : 'Auf der Karte „Baum setzen“ tippen, um den ersten Baum zu erfassen.'}
              action={!trees.length ? <Button title="Zur Karte" icon="map" onPress={() => router.navigate('/')} /> : undefined}
            />
          )
        }
        renderItem={({ item }) => <TreeRow t={item} onPress={() => router.push(`/tree/${item.id}`)} />}
      />
    </View>
  );
}
