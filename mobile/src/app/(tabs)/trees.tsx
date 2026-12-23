import { router, useIsFocused } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { TreeRow } from '@/components/domain';
import { Button, Chip, EmptyState, haptic, Icon, Input, Row, T } from '@/components/ui';
import { createTree, listTasks, listTreeSummaries } from '@/db/repo';
import type { IconName } from '@/domain/constants';
import { speciesDef } from '@/domain/constants';
import type { TreeSummary } from '@/domain/types';
import { MONTHS_SHORT } from '@/lib/date';
import { useData } from '@/lib/store';
import { useLivePosition } from '@/services/location';
import {
  isGoneStatus,
  matchesSearch,
  matchesTreeFilter,
  sortTrees,
  speciesFilterOptions,
  taskCounts,
  TREE_SORT_OPTIONS,
  type SpeciesFilter,
  type TreeSortMode,
} from '@pomokat/shared';
import { colors, font, radius, space, touch } from '@/theme';

type Filter = 'all' | 'undetermined' | 'notCut3' | 'noPosition' | 'noVariety' | 'selfPick' | 'shared' | 'damaged' | 'habitat' | 'replant';

/** `withGone`: Filter zeigt auch abgegangene Bäume (sonst nur mit „Abgegangene“). */
const FILTERS: { value: Filter; label: string; test: (t: TreeSummary) => boolean; withGone?: boolean }[] = [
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
  { value: 'damaged', label: 'Mit Schäden', test: (t) => !!t.damages && Object.keys(t.damages).length > 0 },
  { value: 'habitat', label: 'Habitatbäume', test: (t) => !!t.habitat?.length },
  { value: 'replant', label: 'Nachpflanzung nötig', test: (t) => t.tree_status === 'abgaengig' || isGoneStatus(t.tree_status), withGone: true },
];

export default function TreesScreen() {
  const focused = useIsFocused();
  const { data: trees = [], loading } = useData(() => listTreeSummaries());
  const { data: tasks = [] } = useData(() => listTasks());
  const openTasks = taskCounts(tasks);

  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<TreeSortMode>('meadow');
  const [month, setMonth] = useState<number | null>(null);
  const [species, setSpecies] = useState<SpeciesFilter>('all');
  const [showGone, setShowGone] = useState(false);

  const userPos = useLivePosition(focused && Platform.OS !== 'web' && sort === 'nearby');

  const speciesOptions = useMemo(() => speciesFilterOptions(trees), [trees]);
  const goneCount = useMemo(() => trees.filter((t) => isGoneStatus(t.tree_status)).length, [trees]);

  const shown = useMemo(() => {
    const f = FILTERS.find((x) => x.value === filter)!;
    const filtered = trees.filter(
      (t) =>
        f.test(t) &&
        matchesTreeFilter(t, { species, showGone: showGone || f.withGone }) &&
        (month == null || t.ripening_months.includes(month)) &&
        matchesSearch(q, t.label, t.varieties, t.variety_synonyms, t.meadow_name, t.short_id, t.notes, t.owner_name),
    );
    return sortTrees(filtered, sort, userPos);
  }, [trees, q, filter, month, species, showGone, sort, userPos]);

  // Hauptmonate plus alle vorkommenden Reifemonate (Sorten können 1–12 haben) und der aktive Monat
  const monthChips = useMemo(
    () => [...new Set([7, 8, 9, 10, 11, ...trees.flatMap((t) => t.ripening_months), ...(month ? [month] : [])])].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b),
    [trees, month],
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        data={shown}
        keyExtractor={(item) => item.tree.id}
        contentContainerStyle={{ padding: space.lg, gap: space.sm, paddingBottom: 120 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: space.md, marginBottom: space.sm }}>
            <Row gap={space.sm}>
              <Input
                value={q}
                onChangeText={setQ}
                placeholder="Suchen: Nummer, Sorte, Fläche, ID …"
                autoCorrect={false}
                clearButtonMode="while-editing"
                style={{ flex: 1 }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="QR-Plakette scannen"
                onPress={() => {
                  haptic();
                  router.push('/scan');
                }}
                style={({ pressed }) => [styles.qrBtn, pressed && { opacity: 0.7 }]}>
                <Icon name="qrcode-scan" size={26} color={colors.primaryDark} />
              </Pressable>
            </Row>

            {openTasks.overdue || openTasks.due ? (
              <Button
                title={`Pflegeplanung: ${[openTasks.overdue ? `${openTasks.overdue} überfällig` : null, openTasks.due ? `${openTasks.due} anstehend` : null].filter(Boolean).join(', ')}`}
                icon="calendar-clock"
                variant={openTasks.overdue ? 'accent' : 'secondary'}
                onPress={() => router.push('/tasks')}
              />
            ) : null}

            {/* Sortierung */}
            <View style={{ gap: space.xs }}>
              <T muted size={font.small}>
                Sortieren nach
              </T>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                {TREE_SORT_OPTIONS.map((opt) => (
                  <Chip
                    key={opt.value}
                    label={opt.label}
                    icon={opt.icon as IconName}
                    selected={sort === opt.value}
                    onPress={() => setSort(opt.value)}
                  />
                ))}
              </ScrollView>
              {sort === 'nearby' && !userPos ? (
                <T muted size={font.small}>
                  {Platform.OS === 'web'
                    ? 'Standortmessung ist im Browser deaktiviert – auf dem Smartphone zeigt PomoKat hier die Live-Entfernung in Metern.'
                    : 'GPS-Standort wird ermittelt …'}
                </T>
              ) : null}
            </View>

            {/* Filter */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
              {FILTERS.map((f) => (
                <Chip key={f.value} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
              ))}
            </ScrollView>
            {speciesOptions.length || goneCount ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                {speciesOptions.length ? <Chip label="Alle Obstarten" selected={species === 'all'} onPress={() => setSpecies('all')} /> : null}
                {speciesOptions.map((sp) => (
                  <Chip key={sp} label={speciesDef(sp).label} icon={speciesDef(sp).icon} selected={species === sp} onPress={() => setSpecies(species === sp ? 'all' : sp)} />
                ))}
                {goneCount ? <Chip label={`Abgegangene (${goneCount})`} icon="grave-stone" selected={showGone} onPress={() => setShowGone(!showGone)} color={colors.textMuted} /> : null}
              </ScrollView>
            ) : null}
            <View style={{ gap: space.xs }}>
              <T muted size={font.small}>
                Pflückreife im Monat
              </T>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                {monthChips.map((m) => (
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
              text={trees.length ? 'Filter oder Suche anpassen.' : 'Auf der Karte „Baum setzen“ tippen oder vorhandene Bestandsdaten importieren.'}
              action={
                !trees.length ? (
                  <Row gap={space.sm} wrap>
                    <Button title="Zur Karte" icon="map" onPress={() => router.navigate('/')} />
                    <Button title="Importieren" icon="file-import-outline" variant="secondary" onPress={() => router.push('/import')} />
                  </Row>
                ) : undefined
              }
            />
          )
        }
        renderItem={({ item }) => (
          <TreeRow
            t={item.tree}
            distanceM={sort === 'nearby' ? item.distanceM : null}
            onPress={() => router.push(`/tree/${item.tree.id}`)}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  qrBtn: {
    width: touch.min,
    minHeight: touch.min,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.text,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
