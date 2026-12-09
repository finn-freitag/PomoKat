import { Stack } from 'expo-router';
import { useState } from 'react';

import { TaskList } from '@/components/TaskList';
import { Chip, Row, Screen, T } from '@/components/ui';
import { listTasks } from '@/db/repo';
import { useData } from '@/lib/store';
import { taskCounts } from '@pomokat/shared';
import { colors, font, space } from '@/theme';

/**
 * Pflegeplanung: alle geplanten Maßnahmen (überfällig, anstehend in 14 Tagen,
 * später). Planen geht auf der Seite eines Baums oder einer Fläche.
 * Erinnerungen per Benachrichtigung gibt es (noch) nicht – die App hat kein
 * expo-notifications; die Übersicht und der Hinweis in der Baumliste ersetzen sie.
 */
export default function TasksScreen() {
  const [showDone, setShowDone] = useState(false);
  const { data: tasks = [] } = useData(() => listTasks({ includeDone: showDone }), [showDone]);
  const c = taskCounts(tasks);
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Pflegeplanung' }} />
      <T muted size={font.small}>
        Geplante Maßnahmen für Bäume und Flächen. Planen auf der Seite eines Baums bzw. einer Fläche; „Erledigt“ macht daraus einen normalen Eintrag.
      </T>
      <Row gap={space.lg}>
        <T bold style={{ color: c.overdue ? colors.accent : colors.text }}>{c.overdue} überfällig</T>
        <T bold>{c.due} anstehend</T>
        <T muted>{c.planned} später</T>
      </Row>
      <Row gap={space.sm}>
        <Chip label="Offen" selected={!showDone} onPress={() => setShowDone(false)} />
        <Chip label="Mit erledigten" selected={showDone} onPress={() => setShowDone(true)} />
      </Row>
      <TaskList tasks={tasks} canAdd={false} showTarget title={showDone ? 'Alle Maßnahmen' : 'Offene Maßnahmen'} emptyText="Keine geplanten Maßnahmen." />
    </Screen>
  );
}
