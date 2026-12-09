import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { sortTasks, TASK_STATE_LABELS, taskState, type TaskState } from '@pomokat/shared';
import { Sheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { Badge, Button, ChoiceGroup, confirmDestructive, Field, Icon, Input, NumberStepper, SectionTitle, T } from '@/components/ui';
import { authorWithSelf, completeTask, deleteTask, getSettings, saveTask } from '@/db/repo';
import { LOG_TYPES, logTypeDef } from '@/domain/constants';
import { canEdit, type LogType, type TaskWithTarget } from '@/domain/types';
import { formatDate, parseGermanDate, todayIso } from '@/lib/date';
import { colors, font, radius, space } from '@/theme';

const STATE_COLORS: Record<TaskState, { color: string; bg: string }> = {
  overdue: { color: colors.accent, bg: colors.accentSoft },
  due: { color: colors.warn, bg: colors.warnSoft },
  planned: { color: colors.info, bg: colors.infoSoft },
  done: { color: colors.primary, bg: colors.primarySoft },
};

/**
 * Geplante Maßnahmen (Pflegeplanung) eines Baums, einer Fläche oder aller
 * sichtbaren Daten. „Erledigt“ legt normale Einträge an (bei Flächen-Aufgaben
 * je lebendem Baum einen).
 */
export function TaskList({
  tasks,
  treeId,
  meadowId,
  canAdd,
  showTarget,
  title = 'Geplante Maßnahmen',
  emptyText = 'Keine geplanten Maßnahmen.',
}: {
  tasks: TaskWithTarget[];
  treeId?: string;
  meadowId?: string;
  canAdd: boolean;
  showTarget?: boolean;
  title?: string;
  emptyText?: string;
}) {
  const toast = useToast();
  const [plan, setPlan] = useState<{ type: LogType; dueText: string; notes: string } | null>(null);
  const [done, setDone] = useState<{ task: TaskWithTarget; dateText: string; hours: number | null; notes: string } | null>(null);
  const today = todayIso();
  const list = sortTasks(tasks, today);

  async function savePlan() {
    if (!plan) return;
    const due = parseGermanDate(plan.dueText);
    if (!due) return;
    await saveTask(null, { tree_id: treeId ?? null, meadow_id: meadowId ?? null, type: plan.type, due, notes: plan.notes });
    setPlan(null);
    toast({ message: `${logTypeDef(plan.type).label} geplant (${formatDate(due)})` });
  }

  async function finish() {
    if (!done) return;
    const date = parseGermanDate(done.dateText);
    if (!date) return;
    const s = await getSettings();
    const ids = await completeTask(done.task.id, { date, hours: done.hours, notes: done.notes.trim() || null, author: authorWithSelf(s, null) });
    setDone(null);
    toast({ message: ids.length > 1 ? `Erledigt – ${ids.length} Einträge angelegt` : 'Erledigt – Eintrag angelegt' });
  }

  return (
    <View style={{ gap: space.sm }}>
      <SectionTitle
        right={
          canAdd ? <Button title="Planen" icon="calendar-clock" variant="ghost" compact onPress={() => setPlan({ type: 'erhaltungsschnitt', dueText: formatDate(today), notes: '' })} /> : undefined
        }>
        {title}
      </SectionTitle>
      {list.length ? null : <T muted>{emptyText}</T>}
      {list.map((t) => {
        const st = taskState(t, today);
        const def = logTypeDef(t.type);
        const editable = canEdit(t);
        const target = t.tree_id ? `Baum ${t.tree_label ?? t.tree_short_id ?? ''}` : 'ganze Fläche';
        return (
          <View key={t.id} style={styles.row}>
            <Icon name={def.icon} color={colors.primary} />
            <View style={{ flex: 1, gap: 2 }}>
              <T bold>{def.label}</T>
              <Badge label={TASK_STATE_LABELS[st]} color={STATE_COLORS[st].color} bg={STATE_COLORS[st].bg} />
              <Pressable
                disabled={!showTarget && !(meadowId && t.tree_id)}
                onPress={() => (t.tree_id ? router.push(`/tree/${t.tree_id}`) : t.meadow_id ? router.push(`/meadow/${t.meadow_id}`) : undefined)}>
                <T muted size={font.small}>
                  {[
                    st === 'done' ? `erledigt am ${formatDate(t.done_at)}` : `fällig ${formatDate(t.due)}`,
                    showTarget || (meadowId && t.tree_id) ? target : t.meadow_id && !meadowId ? 'ganze Fläche' : null,
                    showTarget ? t.meadow_name : null,
                    t.notes,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </T>
              </Pressable>
            </View>
            {editable && st !== 'done' ? (
              <View style={{ gap: space.xs }}>
                <Button title="Erledigt" icon="check" variant="secondary" compact onPress={() => setDone({ task: t, dateText: formatDate(today), hours: null, notes: t.notes ?? '' })} />
                <Button
                  title="Löschen"
                  icon="delete-outline"
                  variant="ghost"
                  compact
                  onPress={() => confirmDestructive('Geplante Maßnahme löschen?', `${def.label}, fällig ${formatDate(t.due)}`, 'Löschen', () => deleteTask(t.id))}
                />
              </View>
            ) : null}
          </View>
        );
      })}

      <Sheet visible={!!plan} onClose={() => setPlan(null)} title="Maßnahme planen">
        {plan ? (
          <>
            <Field label="Maßnahme">
              <ChoiceGroup options={LOG_TYPES.filter((l) => l.value !== 'abgang').map((l) => ({ value: l.value, label: l.short, icon: l.icon }))} value={plan.type} onChange={(v) => v && setPlan({ ...plan, type: v })} />
            </Field>
            <Field label="Fällig am" hint="TT.MM.JJJJ">
              <Input value={plan.dueText} onChangeText={(v) => setPlan({ ...plan, dueText: v })} keyboardType="numbers-and-punctuation" />
            </Field>
            {plan.dueText.trim() && !parseGermanDate(plan.dueText) ? <T style={{ color: colors.accent }}>Datum bitte als TT.MM.JJJJ eingeben.</T> : null}
            <Field label="Notiz (optional)" hint={meadowId ? 'Gilt für alle lebenden Bäume der Fläche.' : undefined}>
              <Input value={plan.notes} onChangeText={(v) => setPlan({ ...plan, notes: v })} placeholder="z. B. Leitäste einkürzen" />
            </Field>
            <Button title="Speichern" icon="content-save" big disabled={!parseGermanDate(plan.dueText)} onPress={savePlan} />
          </>
        ) : null}
      </Sheet>

      <Sheet visible={!!done} onClose={() => setDone(null)} title="Als erledigt eintragen">
        {done ? (
          <>
            <T>
              {logTypeDef(done.task.type).label}
              {done.task.meadow_id ? ' – für jeden lebenden Baum der Fläche entsteht ein Eintrag.' : ''}
            </T>
            <Field label="Erledigt am" hint="TT.MM.JJJJ">
              <Input value={done.dateText} onChangeText={(v) => setDone({ ...done, dateText: v })} keyboardType="numbers-and-punctuation" />
            </Field>
            <Field label="Stunden (optional)" hint={done.task.meadow_id ? 'werden auf die Bäume verteilt' : undefined}>
              <NumberStepper value={done.hours} onChange={(v) => setDone({ ...done, hours: v })} step={0.5} min={0} placeholder="–" suffix="h" />
            </Field>
            <Field label="Notiz">
              <Input value={done.notes} onChangeText={(v) => setDone({ ...done, notes: v })} />
            </Field>
            <Button title="Eintrag speichern" icon="check-bold" big disabled={!parseGermanDate(done.dateText)} onPress={finish} />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', backgroundColor: colors.surface, borderRadius: radius.md, padding: space.md, borderWidth: 1, borderColor: colors.border },
});
