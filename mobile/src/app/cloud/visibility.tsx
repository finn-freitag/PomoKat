import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { Button, Card, Screen, T } from '@/components/ui';
import { VisibilityEditor } from '@/components/VisibilityEditor';
import type { VisibilityOverride } from '@/domain/types';
import { resolveVisibility } from '@pomokat/shared';
import { refreshAccount, saveAccountVisibility } from '@/services/account';
import { font } from '@/theme';

/** Konto-Ebene der Sichtbarkeit (vererbt an alle Flächen und Bäume ohne eigene Einstellung). */
export default function AccountVisibilityScreen() {
  const [v, setV] = useState<VisibilityOverride | undefined>(undefined);
  useEffect(() => {
    refreshAccount()
      .then((me) => setV(me.default_visibility ?? {}))
      .catch((e) => Alert.alert('Sichtbarkeit', String(e.message)));
  }, []);
  if (v === undefined) return <Screen><Stack.Screen options={{ title: 'Sichtbarkeit' }} /><T muted>Lädt …</T></Screen>;
  return (
    <Screen
      footer={
        <Button
          title="Speichern"
          icon="content-save"
          big
          onPress={() =>
            saveAccountVisibility(v)
              .then(() => Alert.alert('Sichtbarkeit', 'Gespeichert.'))
              .catch((e) => Alert.alert('Sichtbarkeit', String(e.message)))
          }
        />
      }>
      <Stack.Screen options={{ title: 'Sichtbarkeit (Konto)' }} />
      <T muted size={font.small}>
        Standard für alle Flächen und Bäume, solange dort nichts anderes eingestellt ist. Standard ist privat.
      </T>
      <Card>
        <VisibilityEditor value={v} parent={resolveVisibility()} onChange={(x) => setV(x ?? {})} inheritLabel={null} />
      </Card>
    </Screen>
  );
}
