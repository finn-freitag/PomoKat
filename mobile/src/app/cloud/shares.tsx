import { Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { BlockButton, ReportButton } from '@/components/ReportButton';
import { Button, Card, ChoiceGroup, Field, Input, Row, Screen, SectionTitle, T } from '@/components/ui';
import { ROLE_LABELS, SHARE_ROLES } from '@/domain/constants';
import { createShare, getShares, removeShare, updateShareRole, type SharesData } from '@/services/account';
import { colors, font, space } from '@/theme';

/** Freigaben verwalten: Flächen/Bäume per Benutzername zum Lesen oder Bearbeiten freigeben. */
export default function SharesScreen() {
  const [data, setData] = useState<SharesData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<'read' | 'edit'>('read');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    getShares()
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError(String(e?.message ?? e)));
  }, []);
  useEffect(load, [load]);

  async function add() {
    if (!target || !username.trim()) return;
    const [scope, id] = target.split(':') as ['meadow' | 'tree', string];
    setBusy(true);
    try {
      await createShare(scope, id, username.trim(), role);
      setUsername('');
      load();
    } catch (e) {
      Alert.alert('Freigabe', String((e as Error).message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Freigaben' }} />
      {error ? <T style={{ color: colors.accent }}>{error}</T> : null}
      <T muted size={font.small}>
        Eine Flächenfreigabe gilt für alle Bäume darauf. Geteilte Daten erscheinen beim Empfänger in App und Web mit „geteilt von …“. Neue Flächen und Bäume müssen zuerst synchronisiert sein.
      </T>
      <SectionTitle>Neue Freigabe</SectionTitle>
      <Card>
        <Field label="Was?">
          {data?.targets.length ? (
            <ChoiceGroup options={data.targets.map((t) => ({ value: `${t.scope}:${t.id}`, label: `${t.scope === 'meadow' ? 'Fläche' : ''} ${t.name}`.trim() }))} value={target} onChange={setTarget} />
          ) : (
            <T muted>Noch keine synchronisierten Flächen oder Bäume.</T>
          )}
        </Field>
        <Field label="Mit wem? (Benutzername)">
          <Input value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} placeholder="z. B. streuobst-verein" />
        </Field>
        <Field label="Rolle">
          <ChoiceGroup options={SHARE_ROLES.map((r) => ({ value: r.value, label: r.label }))} value={role} onChange={(v) => v && setRole(v as 'read' | 'edit')} />
        </Field>
        <Button title="Freigeben" icon="share-variant" onPress={add} disabled={busy || !target || !username.trim()} />
      </Card>
      <SectionTitle>Von dir freigegeben</SectionTitle>
      {data?.given.length ? null : <T muted>Noch nichts freigegeben.</T>}
      {data?.given.map((s) => (
        <Card key={s.id}>
          <T bold>{s.scope_name ?? '(gelöscht)'}</T>
          <T muted size={font.small}>
            an {s.target_name} (@{s.target_username})
          </T>
          <ChoiceGroup options={SHARE_ROLES.map((r) => ({ value: r.value, label: r.label }))} value={s.role} onChange={(v) => v && updateShareRole(s.id, v as 'read' | 'edit').then(load).catch((e) => Alert.alert('Freigabe', String(e.message)))} />
          <Button title="Freigabe entziehen" icon="close" variant="danger" compact onPress={() => removeShare(s.id).then(load).catch((e) => Alert.alert('Freigabe', String(e.message)))} />
        </Card>
      ))}
      <SectionTitle>Mit dir geteilt</SectionTitle>
      {data?.received.length ? null : <T muted>Niemand hat bisher etwas mit dir geteilt.</T>}
      {data?.received.map((s) => (
        <Card key={s.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <T bold>{s.scope_name ?? '(gelöscht)'}</T>
              <T muted size={font.small}>
                geteilt von {s.owner_name} · {ROLE_LABELS[s.role]}
              </T>
            </View>
          </Row>
          <Row wrap gap={space.sm}>
            <Button title="Verlassen" variant="ghost" compact onPress={() => removeShare(s.id).then(load)} />
            <ReportButton
              item={s.scope_name ? { target: { type: s.scope, id: s.scope_id }, label: s.scope === 'meadow' ? `Fläche ${s.scope_name}` : s.scope_name, path: `/app/${s.scope === 'meadow' ? 'meadows' : 'trees'}/${s.scope_id}` } : undefined}
              person={{ id: s.owner_id, name: s.owner_name }}
              onBlocked={load}
            />
            <BlockButton person={{ id: s.owner_id, name: s.owner_name }} onBlocked={load} />
          </Row>
        </Card>
      ))}
      <View style={{ height: space.xl }} />
    </Screen>
  );
}
