import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';

import { TreeRow } from '@/components/domain';
import { ForeignContentActions } from '@/components/ReportButton';
import { Sheet } from '@/components/Sheet';
import { TaskList } from '@/components/TaskList';
import { Button, Card, Field, Icon, Input, KeyValue, Row, Screen, SectionTitle, T } from '@/components/ui';
import { getMeadow, getSettings, listOfflineRegions, listTasks, listTreeSummaries, pollinationTrees } from '@/db/repo';
import { formatDate, parseGermanDate } from '@/lib/date';
import { exportMeadowReport } from '@/services/export';
import { findCoveringRegion, isRegionComplete, POLLINATOR_RADIUS_M, pollinationWarnings } from '@pomokat/shared';
import { isGoneStatus, STATUS, STATUS_ORDER } from '@/domain/constants';
import { formatArea, polygonArea } from '@/lib/geo';
import { canEdit } from '@/domain/types';
import { goToMap } from '@/lib/nav';
import { useData } from '@/lib/store';
import { DEFAULT_TILE_SOURCE, resolveTileSource } from '@/map/tileSources';
import { colors, font, space } from '@/theme';

const THREE_YEARS = 3 * 365.25 * 86400000;
const cutOverdue = (lastCut: string | null) => !lastCut || Date.now() - new Date(lastCut).getTime() > THREE_YEARS;

export default function MeadowScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: meadow, loading } = useData(() => getMeadow(id), [id]);
  // Abgegangene Bäume zählen nicht mit und stehen am Ende der Liste
  const { data: allTrees = [] } = useData(() => listTreeSummaries(id), [id]);
  const trees = allTrees.filter((t) => !isGoneStatus(t.tree_status));
  const gone = allTrees.filter((t) => isGoneStatus(t.tree_status));
  const { data: tasks = [] } = useData(() => listTasks({ meadowId: id }), [id]);
  const { data: polTrees = [] } = useData(pollinationTrees);
  const { data: settings } = useData(getSettings);
  const { data: offlineRegions = [] } = useData(listOfflineRegions);
  const [report, setReport] = useState<{ from: string; to: string } | null>(null);

  if (!meadow) return <Screen><T muted>{loading ? 'Lädt …' : 'Fläche nicht gefunden.'}</T></Screen>;

  const notCut = trees.filter((t) => cutOverdue(t.last_cut)).length;
  // Die drei Grundstatus immer zeigen, die übrigen nur, wenn sie vorkommen
  const byStatus = STATUS_ORDER.map((s, i) => ({ s, i, n: trees.filter((t) => t.worst_status === s).length })).filter(({ i, n }) => i < 3 || n > 0);
  const noVariety = trees.filter((t) => !t.worst_status).length;
  // Befruchter-Hinweise für Bäume dieser Fläche (Befruchter dürfen auch außerhalb stehen)
  const onMeadow = new Set(trees.map((t) => t.id));
  const pollination = pollinationWarnings(polTrees).filter((w) => onMeadow.has(w.tree_id));
  const year = new Date().getFullYear();
  const activeSource = resolveTileSource(settings?.tileSource ?? DEFAULT_TILE_SOURCE, settings?.customTileUrl ?? '');
  const coveringRegion = meadow.polygon.length >= 3 ? findCoveringRegion(meadow.polygon, offlineRegions, activeSource.id) : null;
  const offlineComplete = coveringRegion ? isRegionComplete(coveringRegion) : false;

  async function runReport() {
    if (!report) return;
    const from = report.from.trim() ? parseGermanDate(report.from) : null;
    const to = report.to.trim() ? parseGermanDate(report.to) : null;
    if ((report.from.trim() && !from) || (report.to.trim() && !to)) {
      Alert.alert('Zeitraum', 'Bitte Datum als TT.MM.JJJJ eingeben (oder leer lassen).');
      return;
    }
    setReport(null);
    await exportMeadowReport(id, from, to);
  }

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: meadow.name,
          headerRight: () => !canEdit(meadow) ? null : (
            <Pressable onPress={() => router.push(`/meadow/${id}/edit`)} accessibilityLabel="Fläche bearbeiten" style={{ padding: space.sm }}>
              <Icon name="pencil" size={28} color={colors.primaryDark} />
            </Pressable>
          ),
        }}
      />

      <Card>
        <KeyValue k="Größe" v={meadow.polygon.length >= 3 ? formatArea(polygonArea(meadow.polygon)) : 'kein Umriss'} />
        <KeyValue k="Bäume" v={`${trees.length}${gone.length ? ` (+ ${gone.length} abgegangen)` : ''}`} />
        <KeyValue k="> 3 Jahre ohne Schnitt" v={<T bold style={{ color: notCut ? colors.accent : colors.text }}>{String(notCut)}</T>} />
        <Row wrap gap={space.md} style={{ paddingTop: space.xs }}>
          {byStatus.map(({ s, n }) => (
            <T key={s} size={font.small} style={{ color: STATUS[s].color, fontWeight: '700' }}>
              {STATUS[s].label}: {n}
            </T>
          ))}
          <T size={font.small} muted>
            ohne Sorte: {noVariety}
          </T>
        </Row>
        {meadow.parcel ? <KeyValue k="Flurstück" v={meadow.parcel} /> : null}
        {meadow.funding_program && canEdit(meadow) ? <KeyValue k="Förderprogramm" v={`${meadow.funding_program}${meadow.contract_number ? ` · Nr. ${meadow.contract_number}` : ''}`} /> : null}
        {meadow.managed_since ? <KeyValue k="Bewirtschaftung seit" v={meadow.managed_since.length >= 10 ? formatDate(meadow.managed_since) : meadow.managed_since} /> : null}
        {meadow.notes ? <T>{meadow.notes}</T> : null}
        {meadow.owner_name ? <T muted size={font.small}>Geteilt von {meadow.owner_name}{meadow.role === 'read' ? ' (nur lesen)' : ''}</T> : null}
        {meadow.self_pick ? <T size={font.small} style={{ color: colors.accent, fontWeight: '700' }}>Selbstpflücken erlaubt</T> : null}
      </Card>

      {canEdit(meadow) ? <Button title="Sammel-Einsatz erfassen" icon="account-group" big onPress={() => router.push(`/meadow/${id}/batch`)} disabled={!trees.length} /> : null}
      <Row gap={space.sm}>
        <Button title="Auf Karte" icon="map" variant="secondary" style={{ flex: 1 }} onPress={() => goToMap({ focusMeadow: id })} />
        {canEdit(meadow) ? <Button title="Umriss ändern" icon="vector-polyline-edit" variant="secondary" style={{ flex: 1 }} onPress={() => goToMap({ editMeadow: id })} /> : null}
      </Row>

      {Platform.OS !== 'web' && meadow.polygon.length >= 3 ? (
        coveringRegion ? (
          <Card style={{ backgroundColor: offlineComplete ? colors.primarySoft : colors.warnSoft, borderColor: offlineComplete ? colors.primary : colors.warn }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row style={{ flex: 1 }} gap={space.sm}>
                <Icon
                  name={offlineComplete ? 'check-circle-outline' : 'alert-circle-outline'}
                  color={offlineComplete ? colors.primaryDark : colors.warn}
                />
                <View style={{ flex: 1 }}>
                  <T bold size={font.small} style={{ color: offlineComplete ? colors.primaryDark : colors.warn }}>
                    {offlineComplete ? 'Offline-Karte für diese Fläche gespeichert' : 'Offline-Karte unvollständig'}
                  </T>
                  <T muted size={font.small}>
                    {coveringRegion.name} · {activeSource.name}
                    {!offlineComplete ? ` (${coveringRegion.cached_count}/${coveringRegion.tile_count})` : ''}
                  </T>
                </View>
              </Row>
              <Button
                title={offlineComplete ? 'Verwalten' : 'Nachladen'}
                variant="secondary"
                compact
                onPress={() => router.push('/offline-maps')}
              />
            </Row>
          </Card>
        ) : (
          <Button
            title="Fläche offline speichern"
            icon="cloud-download-outline"
            variant="secondary"
            onPress={() => router.push(`/offline-maps?meadowId=${id}`)}
          />
        )
      ) : null}

      <Button title="Maßnahmennachweis (CSV)" icon="file-document-outline" variant="secondary" onPress={() => setReport({ from: `01.01.${year}`, to: `31.12.${year}` })} />

      {pollination.length ? (
        <Card style={{ backgroundColor: colors.warnSoft, borderColor: colors.warn }}>
          <Row>
            <Icon name="bee-flower" color={colors.warn} />
            <T bold style={{ flex: 1, color: colors.warn }}>
              Befruchter-Hinweis
            </T>
          </Row>
          <T size={font.small}>
            Triploide Sorten ohne diploiden Befruchter ähnlicher Blütezeit im Umkreis von {POLLINATOR_RADIUS_M} m:{' '}
            {pollination.map((w) => `Baum ${trees.find((t) => t.id === w.tree_id)?.label ?? '?'} (${w.varieties.join(', ')})`).join(', ')}.
          </T>
        </Card>
      ) : null}

      <TaskList tasks={tasks} meadowId={id} canAdd={canEdit(meadow)} title="Geplante Maßnahmen" emptyText="Keine geplanten Maßnahmen für diese Fläche oder ihre Bäume." />

      <SectionTitle>Bäume</SectionTitle>
      {!trees.length ? <T muted>Noch keine Bäume auf dieser Fläche. Bäume, die innerhalb des Umrisses gesetzt werden, landen automatisch hier.</T> : null}
      <View style={{ gap: space.sm }}>
        {trees.map((t) => (
          <TreeRow key={t.id} t={t} onPress={() => router.push(`/tree/${t.id}`)} />
        ))}
      </View>
      {gone.length ? (
        <>
          <SectionTitle>Abgegangene Bäume ({gone.length})</SectionTitle>
          <View style={{ gap: space.sm }}>
            {gone.map((t) => (
              <TreeRow key={t.id} t={t} onPress={() => router.push(`/tree/${t.id}`)} />
            ))}
          </View>
        </>
      ) : null}

      {meadow.owner_id && settings?.accountId && meadow.owner_id !== settings.accountId ? (
        <ForeignContentActions item={{ target: { type: 'meadow', id }, label: 'Diese Fläche', path: `/app/meadows/${id}` }} person={{ id: meadow.owner_id, name: meadow.owner_name ?? 'Diese Person' }} />
      ) : null}

      <Sheet visible={!!report} onClose={() => setReport(null)} title="Maßnahmennachweis">
        {report ? (
          <>
            <T muted>Alle Einträge der Bäume dieser Fläche im Zeitraum, mit Flächenangaben und Summen je Maßnahme – z. B. für Förderanträge.</T>
            <Row gap={space.sm} style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Field label="von">
                  <Input value={report.from} onChangeText={(v) => setReport({ ...report, from: v })} placeholder="TT.MM.JJJJ" keyboardType="numbers-and-punctuation" />
                </Field>
              </View>
              <View style={{ flex: 1 }}>
                <Field label="bis">
                  <Input value={report.to} onChangeText={(v) => setReport({ ...report, to: v })} placeholder="TT.MM.JJJJ" keyboardType="numbers-and-punctuation" />
                </Field>
              </View>
            </Row>
            <Button title="CSV teilen" icon="share-variant" big onPress={runReport} />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}
