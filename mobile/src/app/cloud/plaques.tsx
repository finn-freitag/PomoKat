import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button, Card, ChoiceGroup, Field, Screen, T } from '@/components/ui';
import { listMeadows } from '@/db/repo';
import { useData } from '@/lib/store';
import { sharePlaquesPdf } from '@/services/account';
import { font } from '@/theme';

/** QR-Plaketten als PDF aus der Cloud erzeugen und teilen (z. B. an eine Druckerei für Alu-Schilder). */
export default function PlaquesScreen() {
  const { data: meadows = [] } = useData(listMeadows);
  const [meadow, setMeadow] = useState<string | null>(null);
  const [layout, setLayout] = useState<'sheet' | 'single'>('sheet');
  const [busy, setBusy] = useState(false);
  async function make() {
    setBusy(true);
    try {
      await sharePlaquesPdf({ meadowId: meadow ?? undefined, layout });
    } catch (e) {
      Alert.alert('QR-Plaketten', String((e as Error).message));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen footer={<Button title={busy ? 'Erzeuge PDF …' : 'PDF erzeugen und teilen'} icon="share-variant" big onPress={make} disabled={busy} />}>
      <Stack.Screen options={{ title: 'QR-Plaketten' }} />
      <T muted size={font.small}>
        Jede Plakette (85 × 55 mm) zeigt QR-Code und groß die Sorte. Der QR-Code führt zur öffentlichen Infoseite – sie aktualisiert sich, wenn die Sorte später bestimmt wird. Bäume müssen synchronisiert sein.
      </T>
      <Card>
        <Field label="Bäume">
          <ChoiceGroup options={[{ value: '__all', label: 'Alle' }, ...meadows.map((m) => ({ value: m.id, label: m.name }))]} value={meadow ?? '__all'} onChange={(v) => setMeadow(!v || v === '__all' ? null : v)} />
        </Field>
        <Field label="Layout">
          <ChoiceGroup
            options={[
              { value: 'sheet', label: 'A4-Bogen (10 je Seite)' },
              { value: 'single', label: 'Einzeln' },
            ]}
            value={layout}
            onChange={(v) => v && setLayout(v as 'sheet' | 'single')}
          />
        </Field>
      </Card>
    </Screen>
  );
}
