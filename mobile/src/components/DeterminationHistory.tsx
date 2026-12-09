import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { currentDetermination, matchesSearch } from '@pomokat/shared';
import { DictationInput } from '@/components/DictationInput';
import { Sheet } from '@/components/Sheet';
import { Button, ChoiceGroup, Field, Icon, Input, Row, SectionTitle, T } from '@/components/ui';
import { deleteDetermination, getSettings, listDeterminations, saveDetermination, type DeterminationInput } from '@/db/repo';
import { DETERMINATION_METHODS, determinationMethodLabel, STATUS, STATUS_ORDER, statusDef } from '@/domain/constants';
import type { Determination, DeterminationStatus, Variety } from '@/domain/types';
import { formatDate, parseGermanDate, todayIso } from '@/lib/date';
import { useData } from '@/lib/store';
import { colors, font, radius, space } from '@/theme';

type Draft = Omit<DeterminationInput, 'date' | 'sample_count'> & { dateText: string; sampleText: string };

/**
 * Bestimmungshistorie einer Sorte am Baum: mehrere Bestimmungen nacheinander.
 * Maßgeblich (und oben am Baum angezeigt) ist die jüngste mit Ergebnis.
 */
export function DeterminationHistory({ graftId, varieties, editable, currentVarietyId }: { graftId: string; varieties: Variety[]; editable: boolean; currentVarietyId: string | null }) {
  const { data: entries = [] } = useData(() => listDeterminations(graftId), [graftId]);
  const [edit, setEdit] = useState<{ id: string | null; d: Draft } | null>(null);
  const [search, setSearch] = useState('');
  const current = currentDetermination(entries);
  const hits = useMemo(() => (search.trim() ? varieties.filter((v) => matchesSearch(search, v.name, v.synonyms)).slice(0, 12) : []), [search, varieties]);
  const vname = (id: string | null) => varieties.find((v) => v.id === id)?.name ?? null;

  async function startNew() {
    const s = await getSettings();
    setEdit({ id: null, d: { dateText: formatDate(todayIso()), determined_by: s.accountName || s.userName || null, status: 'verdacht', variety_id: currentVarietyId, method: 'vor_ort', sampleText: '', notes: null } });
  }

  function startEdit(e: Determination) {
    setEdit({ id: e.id, d: { dateText: formatDate(e.date), determined_by: e.determined_by, status: e.status, variety_id: e.variety_id, method: e.method, sampleText: e.sample_count != null ? String(e.sample_count) : '', notes: e.notes } });
  }

  async function save() {
    if (!edit) return;
    const date = parseGermanDate(edit.d.dateText);
    if (!date) return Alert.alert('Datum', 'Bitte Datum als TT.MM.JJJJ eingeben.');
    const n = edit.d.sampleText.trim() ? Math.round(Number(edit.d.sampleText)) : null;
    if (n != null && (!Number.isFinite(n) || n < 0)) return Alert.alert('Belegfrüchte', 'Bitte eine Anzahl eingeben.');
    await saveDetermination(edit.id, graftId, {
      date,
      determined_by: edit.d.determined_by?.trim() || null,
      status: edit.d.status,
      variety_id: edit.d.variety_id,
      method: edit.d.method,
      sample_count: n,
      notes: edit.d.notes?.trim() || null,
    });
    setEdit(null);
  }

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => edit && setEdit({ ...edit, d: { ...edit.d, [k]: v } });

  return (
    <View style={{ gap: space.sm }}>
      <SectionTitle right={editable ? <Button title="Hinzufügen" icon="plus" variant="ghost" compact onPress={startNew} /> : undefined}>Bestimmung</SectionTitle>
      <T muted size={font.small}>
        Maßgeblich ist die jüngste Bestimmung mit Ergebnis. Schritte wie „Belegfrüchte gesendet“ mit Status „Unbestimmt“ ändern den Stand nicht.
      </T>
      {entries.length ? (
        entries.map((e) => {
          const def = statusDef(e.status);
          return (
            <Pressable
              key={e.id}
              disabled={!editable}
              onPress={() => startEdit(e)}
              accessibilityRole={editable ? 'button' : undefined}
              style={({ pressed }) => [styles.entry, current?.id === e.id && styles.current, pressed && { opacity: 0.7 }]}>
              <Icon name={def.icon} color={def.color} />
              <View style={{ flex: 1 }}>
                <T bold>
                  {def.label} · {formatDate(e.date)}
                  {current?.id === e.id ? ' (maßgeblich)' : ''}
                </T>
                <T muted size={font.small}>
                  {[e.determined_by, e.variety_name ? `Ergebnis: ${e.variety_name}` : null, e.method ? determinationMethodLabel(e.method) : null, e.sample_count ? `${e.sample_count} Belegfrüchte` : null]
                    .filter(Boolean)
                    .join(' · ')}
                </T>
                {e.notes ? <T size={font.small}>{e.notes}</T> : null}
              </View>
              {editable ? <Icon name="pencil" size={20} color={colors.textMuted} /> : null}
            </Pressable>
          );
        })
      ) : (
        <T muted>Noch keine Bestimmung erfasst.</T>
      )}

      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Bestimmung bearbeiten' : 'Bestimmung hinzufügen'}>
        {edit ? (
          <>
            <ChoiceGroup<DeterminationStatus>
              options={STATUS_ORDER.map((s) => ({ value: s, label: STATUS[s].label, icon: STATUS[s].icon }))}
              value={edit.d.status}
              onChange={(v) => v && set('status', v)}
            />
            <Row gap={space.sm} style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Field label="Datum">
                  <Input value={edit.d.dateText} onChangeText={(v) => set('dateText', v)} placeholder="TT.MM.JJJJ" keyboardType="numbers-and-punctuation" />
                </Field>
              </View>
              <View style={{ flex: 1.4 }}>
                <Field label="Bestimmt von">
                  <Input value={edit.d.determined_by ?? ''} onChangeText={(v) => set('determined_by', v)} placeholder="Name" />
                </Field>
              </View>
            </Row>
            <Field label="Methode">
              <ChoiceGroup options={DETERMINATION_METHODS.map((m) => ({ value: m.value, label: m.label }))} value={edit.d.method} onChange={(v) => set('method', v)} allowDeselect />
            </Field>
            <Field label="Belegfrüchte (Anzahl)">
              <Input value={edit.d.sampleText} onChangeText={(v) => set('sampleText', v)} keyboardType="number-pad" placeholder="optional" />
            </Field>
            <Field label="Ergebnis (Sorte)" hint="Eine genannte Sorte wird als Sorte am Baum übernommen.">
              {edit.d.variety_id ? (
                <Row>
                  <T bold style={{ flex: 1 }}>
                    {vname(edit.d.variety_id) ?? 'Sorte'}
                  </T>
                  <Button title="Entfernen" icon="close" variant="ghost" compact onPress={() => set('variety_id', null)} />
                </Row>
              ) : (
                <>
                  <Input value={search} onChangeText={setSearch} placeholder="Sorte suchen …" autoCorrect={false} />
                  <Row wrap gap={space.xs}>
                    {hits.map((v) => (
                      <Button
                        key={v.id}
                        title={v.name}
                        variant="secondary"
                        compact
                        onPress={() => {
                          set('variety_id', v.id);
                          setSearch('');
                        }}
                      />
                    ))}
                  </Row>
                </>
              )}
            </Field>
            <Field label="Begründung / Notiz">
              <DictationInput value={edit.d.notes ?? ''} onChangeText={(v) => set('notes', v)} placeholder="z. B. Belegfrüchte an X gesendet, Kelch geschlossen …" />
            </Field>
            <Button title="Speichern" icon="content-save" big onPress={save} />
            {edit.id ? (
              <Button
                title="Bestimmung löschen"
                icon="delete-outline"
                variant="danger"
                onPress={() =>
                  Alert.alert('Bestimmung löschen?', undefined, [
                    { text: 'Abbrechen', style: 'cancel' },
                    {
                      text: 'Löschen',
                      style: 'destructive',
                      onPress: async () => {
                        await deleteDetermination(edit.id!, graftId);
                        setEdit(null);
                      },
                    },
                  ])
                }
              />
            ) : null}
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  entry: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  current: { borderColor: colors.primary },
});
