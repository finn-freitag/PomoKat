import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { DictationInput } from '@/components/DictationInput';
import { TreeRow } from '@/components/domain';
import { useToast } from '@/components/Toast';
import { Button, ChoiceGroup, Field, Input, NumberStepper, Row, Screen, SectionTitle, T } from '@/components/ui';
import { addLogsBatch, authorWithSelf, deleteLogs, getMeadow, getSettings, listTreeSummaries } from '@/db/repo';
import { splitMinutes } from '@pomokat/shared';
import { isGoneStatus, LOG_TYPES, logTypeDef } from '@/domain/constants';
import type { LogType } from '@/domain/types';
import { formatDate, parseGermanDate, todayIso } from '@/lib/date';
import { goBack } from '@/lib/nav';
import { useData } from '@/lib/store';
import { font, space } from '@/theme';

/**
 * Sammel-Einsatz: z. B. „Heute Bäume 3–17 geschnitten, 4 Std.“ – ideal für
 * Vereinseinsätze. Die Stunden werden gleichmäßig auf die Bäume verteilt.
 */
export default function BatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const { data: meadow } = useData(() => getMeadow(id), [id]);
  // Abgegangene Bäume nicht für Sammel-Einsätze anbieten
  const { data: allTrees = [] } = useData(() => listTreeSummaries(id), [id]);
  const trees = allTrees.filter((t) => !isGoneStatus(t.tree_status));
  const [type, setType] = useState<LogType>('erhaltungsschnitt');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dateText, setDateText] = useState('');
  const [hours, setHours] = useState<number | null>(null);
  const [people, setPeople] = useState('');
  const [notes, setNotes] = useState('');

  const date = dateText ? parseGermanDate(dateText) : todayIso();
  const allSelected = trees.length > 0 && selected.size === trees.length;
  const sorted = useMemo(() => trees, [trees]);

  const toggle = (tid: string) => {
    const next = new Set(selected);
    if (next.has(tid)) next.delete(tid);
    else next.add(tid);
    setSelected(next);
  };

  async function save() {
    if (!date || !selected.size) return;
    const settings = await getSettings();
    // Gesamtzeit ohne Rundungsverlust auf die Bäume verteilen
    const minutes = hours ? splitMinutes(hours * 60, selected.size) : undefined;
    // Mit Cloud-Konto setzt der Server den eigenen Namen (user_name) – sonst doppelt gezählt
    const author = authorWithSelf(settings, people);
    const ids = await addLogsBatch([...selected], { type, date, notes: notes.trim() || null, author }, minutes);
    toast({ message: `${logTypeDef(type).label} für ${ids.length} ${ids.length === 1 ? 'Baum' : 'Bäume'} gespeichert`, actionLabel: 'Rückgängig', onAction: () => deleteLogs(ids) });
    goBack();
  }

  return (
    <Screen
      footer={
        <Button title={`Für ${selected.size} ${selected.size === 1 ? 'Baum' : 'Bäume'} speichern`} icon="check-bold" big onPress={save} disabled={!selected.size || !date} />
      }>
      <Stack.Screen options={{ title: `Einsatz · ${meadow?.name ?? ''}` }} />

      <Field label="Maßnahme">
        <ChoiceGroup options={LOG_TYPES.filter((l) => l.value !== 'ertrag').map((l) => ({ value: l.value, label: l.short, icon: l.icon }))} value={type} onChange={(v) => v && setType(v)} />
      </Field>

      <Row gap={space.sm} style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field label="Datum" hint="Leer = heute">
            <Input value={dateText} onChangeText={setDateText} placeholder={formatDate(todayIso())} keyboardType="numbers-and-punctuation" />
          </Field>
        </View>
      </Row>

      <Field label="Stunden gesamt (optional)" hint="Wird gleichmäßig auf die gewählten Bäume verteilt.">
        <NumberStepper value={hours} onChange={setHours} step={0.5} min={0} placeholder="–" suffix="Std." />
      </Field>

      <Field label="Beteiligte (optional)">
        <Input value={people} onChangeText={setPeople} placeholder="z. B. Anna, Ben, Obstbauverein" />
      </Field>

      <Field label="Notiz">
        <DictationInput value={notes} onChangeText={setNotes} />
      </Field>

      <SectionTitle right={<Button title={allSelected ? 'Keinen' : 'Alle'} variant="ghost" compact onPress={() => setSelected(allSelected ? new Set() : new Set(trees.map((t) => t.id)))} />}>
        Bäume ({selected.size}/{trees.length})
      </SectionTitle>
      <T muted size={font.small}>
        Tippen zum Auswählen.
      </T>
      <View style={{ gap: space.sm }}>
        {sorted.map((t) => (
          <TreeRow key={t.id} t={t} selectMode selected={selected.has(t.id)} onPress={() => toggle(t.id)} />
        ))}
      </View>
    </Screen>
  );
}
