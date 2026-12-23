import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, EmptyState, Icon, Row, Screen, T } from '@/components/ui';
import { listMeadows } from '@/db/repo';
import { formatArea, polygonArea } from '@/lib/geo';
import { goToMap } from '@/lib/nav';
import { useData } from '@/lib/store';
import { colors, font, space } from '@/theme';

export default function MeadowsScreen() {
  const { data: meadows = [], loading } = useData(listMeadows);

  return (
    <Screen>
      <Button
        title="Neue Fläche auf der Karte zeichnen"
        icon="vector-polygon"
        big
        onPress={() => goToMap({ draw: '1' })}
      />
      {!loading && !meadows.length ? (
        <EmptyState
          icon="vector-polygon"
          title="Noch keine Flächen"
          text="Lege deine Streuobstwiesen oder Flurstücke als Umriss auf dem Luftbild an oder importiere bestehende GeoJSON-/KML-Flächen."
          action={<Button title="Daten importieren" icon="file-import-outline" variant="secondary" onPress={() => router.push('/import')} />}
        />
      ) : null}
      {meadows.map((m) => (
        <Card key={m.id} onPress={() => router.push(`/meadow/${m.id}`)}>
          <Row gap={space.md}>
            <View style={{ width: 16, alignSelf: 'stretch', borderRadius: 8, backgroundColor: m.color, borderWidth: 1, borderColor: colors.text }} />
            <View style={{ flex: 1, gap: 2 }}>
              <T bold size={font.title}>
                {m.name}
              </T>
              <T muted>
                {m.tree_count} {m.tree_count === 1 ? 'Baum' : 'Bäume'} · {m.polygon.length >= 3 ? formatArea(polygonArea(m.polygon)) : 'ohne Umriss'}
              </T>
            </View>
            <Icon name="chevron-right" size={30} color={colors.textMuted} />
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
