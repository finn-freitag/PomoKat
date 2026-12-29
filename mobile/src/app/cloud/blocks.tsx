import { Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import type { BlockedUser } from '@pomokat/shared';
import { useToast } from '@/components/Toast';
import { Button, Card, Screen, T } from '@/components/ui';
import { getBlocks, unblockUser } from '@/services/reports';
import { colors, font } from '@/theme';

/** Blockierte Personen ansehen und Blockierungen aufheben. */
export default function BlocksScreen() {
  const toast = useToast();
  const [blocks, setBlocks] = useState<BlockedUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    getBlocks()
      .then((b) => {
        setBlocks(b);
        setError(null);
      })
      .catch((e) => setError(String(e?.message ?? e)));
  }, []);
  useEffect(load, [load]);

  async function unblock(b: BlockedUser) {
    setBusy(b.user_id);
    try {
      await unblockUser(b.user_id);
      toast({ message: `${b.display_name} ist nicht mehr blockiert` });
      load();
    } catch (e) {
      Alert.alert('Blockierte Personen', String((e as Error).message));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Blockierte Personen' }} />
      {error ? <T style={{ color: colors.accent }}>{error}</T> : null}
      <T muted size={font.small}>
        Diese Personen können dir nichts freigeben. Wenn du eine Blockierung aufhebst, kommen frühere Freigaben nicht zurück, die Person kann dir aber wieder etwas freigeben.
      </T>
      {blocks && !blocks.length ? <T muted>Du hast niemanden blockiert.</T> : null}
      {blocks?.map((b) => (
        <Card key={b.user_id}>
          <T bold>{b.display_name}</T>
          <T muted size={font.small}>
            @{b.username}
          </T>
          <Button title="Blockierung aufheben" variant="secondary" compact onPress={() => unblock(b)} loading={busy === b.user_id} />
        </Card>
      ))}
    </Screen>
  );
}
