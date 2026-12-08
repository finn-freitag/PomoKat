import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';

import { TreeRow } from '@/components/domain';
import { Button, Card, Icon, KeyValue, Row, Screen, SectionTitle, T } from '@/components/ui';
import { getMeadow, listTreeSummaries } from '@/db/repo';
import { STATUS, STATUS_ORDER } from '@/domain/constants';
import { formatArea, polygonArea } from '@/lib/geo';
import { goToMap } from '@/lib/nav';
import { useData } from '@/lib/store';
import { colors, font, space } from '@/theme';

const THREE_YEARS = 3 * 365.25 * 86400000;
const cutOverdue = (lastCut: string | null) => !lastCut || Date.now() - new Date(lastCut).getTime() > THREE_YEARS;

export default function MeadowScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: meadow, loading } = useData(() => getMeadow(id), [id]);
  const { data: trees = [] } = useData(() => listTreeSummaries(id), [id]);

  if (!meadow) return <Screen><T muted>{loading ? 'Lädt …' : 'Fläche nicht gefunden.'}</T></Screen>;

  const notCut = trees.filter((t) => cutOverdue(t.last_cut)).length;
  const byStatus = STATUS_ORDER.map((s) => ({ s, n: trees.filter((t) => t.worst_status === s).length }));
  const noVariety = trees.filter((t) => !t.worst_status).length;

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: meadow.name,
          headerRight: () => (
            <Pressable onPress={() => router.push(`/meadow/${id}/edit`)} accessibilityLabel="Fläche bearbeiten" style={{ padding: space.sm }}>
              <Icon name="pencil" size={28} color={colors.primaryDark} />
            </Pressable>
          ),
        }}
      />

      <Card>
        <KeyValue k="Größe" v={meadow.polygon.length >= 3 ? formatArea(polygonArea(meadow.polygon)) : 'kein Umriss'} />
        <KeyValue k="Bäume" v={String(trees.length)} />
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
        {meadow.notes ? <T>{meadow.notes}</T> : null}
      </Card>

      <Button title="Sammel-Einsatz erfassen" icon="account-group" big onPress={() => router.push(`/meadow/${id}/batch`)} disabled={!trees.length} />
      <Row gap={space.sm}>
        <Button title="Auf Karte" icon="map" variant="secondary" style={{ flex: 1 }} onPress={() => goToMap({ focusMeadow: id })} />
        <Button title="Umriss ändern" icon="vector-polyline-edit" variant="secondary" style={{ flex: 1 }} onPress={() => goToMap({ editMeadow: id })} />
      </Row>

      <SectionTitle>Bäume</SectionTitle>
      {!trees.length ? <T muted>Noch keine Bäume auf dieser Fläche. Bäume, die innerhalb des Umrisses gesetzt werden, landen automatisch hier.</T> : null}
      <View style={{ gap: space.sm }}>
        {trees.map((t) => (
          <TreeRow key={t.id} t={t} onPress={() => router.push(`/tree/${t.id}`)} />
        ))}
      </View>
    </Screen>
  );
}
