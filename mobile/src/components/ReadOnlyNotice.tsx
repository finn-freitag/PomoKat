import { Stack } from 'expo-router';

import { Button, Card, Screen, T } from '@/components/ui';
import { goBack } from '@/lib/nav';

/** Hinweis statt Bearbeiten, wenn Daten nur zum Lesen freigegeben sind. */
export function ReadOnlyNotice({ title = 'Nur Lesezugriff' }: { title?: string }) {
  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      <Card>
        <T bold>Nur Lesezugriff</T>
        <T muted>Dieser Baum ist für dich nur zum Ansehen freigegeben. Änderungen kann nur die Eigentümerin bzw. der Eigentümer oder eine Person mit Bearbeitungsrecht vornehmen.</T>
      </Card>
      <Button title="Zurück" icon="arrow-left" variant="secondary" onPress={goBack} />
    </Screen>
  );
}
