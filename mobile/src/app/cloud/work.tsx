import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';

import { Card, ChoiceGroup, KeyValue, Screen, SectionTitle, T } from '@/components/ui';
import type { WorkRow } from '@pomokat/shared';
import { getWork } from '@/services/account';
import { colors, font } from '@/theme';

/** Arbeitsstunden pro Person und Fläche (inkl. geteilter Flächen). */
export default function WorkScreen() {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [rows, setRows] = useState<WorkRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    getWork(year)
      .then((r) => alive && setRows(r.rows))
      .catch((e) => alive && setError(String(e.message)));
    return () => {
      alive = false;
    };
  }, [year]);
  const people = new Map<string, number>();
  for (const r of rows ?? []) people.set(r.person, (people.get(r.person) ?? 0) + r.minutes);
  const h = (m: number) => `${(m / 60).toLocaleString('de-DE', { maximumFractionDigits: 1 })} h`;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Arbeitsstunden' }} />
      <ChoiceGroup options={[thisYear, thisYear - 1, thisYear - 2].map((y) => ({ value: y, label: String(y) }))} value={year} onChange={(v) => v && setYear(v)} />
      {error ? <T style={{ color: colors.accent }}>{error}</T> : null}
      {rows && !rows.length ? <T muted>Keine Einsätze in diesem Jahr.</T> : null}
      {people.size ? (
        <>
          <SectionTitle>Pro Person</SectionTitle>
          <Card>
            {[...people.entries()].map(([p, m]) => (
              <KeyValue key={p} k={p} v={h(m)} />
            ))}
          </Card>
          <SectionTitle>Pro Person und Fläche</SectionTitle>
          {rows!.map((r) => (
            <Card key={`${r.person}-${r.meadow}`}>
              <T bold>{r.person}</T>
              <T muted size={font.small}>
                {r.meadow} · {h(r.minutes)} · {r.trees} Bäume · {r.entries} Einträge
              </T>
            </Card>
          ))}
        </>
      ) : null}
      <T muted size={font.small}>
        Stunden aus Sammel-Einsätzen und der Dauer von Einträgen; die Dauer wird auf alle Beteiligten verteilt. Neue Einträge erscheinen nach der Synchronisation.
      </T>
    </Screen>
  );
}
