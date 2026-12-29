import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { DictationInput } from '@/components/DictationInput';
import { BoniturPicker, LastActivity, PhotoThumb, StatusBadge, YieldChart } from '@/components/domain';
import { ForeignContentActions } from '@/components/ReportButton';
import { Sheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { ActionTile, Badge, Button, Card, ChoiceGroup, confirmDestructive, Field, Icon, Input, KeyValue, NumberStepper, Row, Screen, SectionTitle, T } from '@/components/ui';
import { addLog, authorWithSelf, deleteLogs, getSettings, updateLog, getTreeSummary, listGrafts, listLogs, listPhotos, listTasks, pollinationTrees, yieldHistory } from '@/db/repo';
import { TaskList } from '@/components/TaskList';
import { BONITUR, crownFormLabel, formatHarvest, formatPlantingYear, HARVEST_UNITS, harvestToKg, harvestUnitDef, LOG_TYPES, logTypeDef, PHOTO_KINDS, photoKindLabel, speciesDef, statusDef, stemFormLabel, treeStatusDef } from '@/domain/constants';
import { ConditionView } from '@/components/TreeCondition';
import { canEdit, type CareLog, type HarvestUnit, type LogType, type PhotoKind } from '@/domain/types';
import { formatDate, MONTHS, parseGermanDate, todayIso } from '@/lib/date';
import { goToMap } from '@/lib/nav';
import { backdatedYieldDate, pollinationHint, pollinationWarnings } from '@pomokat/shared';
import { useData } from '@/lib/store';
import { askPhotoSource, capturePhotos } from '@/services/photos';
import { colors, font, radius, space } from '@/theme';

/** Gelöschten Eintrag als neuen Eintrag (neue ID) wiederherstellen. */
function restoreLogAsNew(log: CareLog) {
  return addLog({
    tree_id: log.tree_id,
    graft_id: log.graft_id,
    type: log.type,
    date: log.date,
    bonitur: log.bonitur,
    kg: log.kg,
    amount: log.amount,
    unit: log.unit,
    duration_min: log.duration_min,
    notes: log.notes,
    author: log.author,
  });
}

export default function TreeScreen() {
  const { id, isNew } = useLocalSearchParams<{ id: string; isNew?: string }>();
  const toast = useToast();
  const { data: tree, loading } = useData(() => getTreeSummary(id), [id]);
  const { data: grafts = [] } = useData(() => listGrafts(id), [id]);
  const { data: logs = [] } = useData(() => listLogs(id), [id]);
  const { data: photos = [] } = useData(() => listPhotos(id), [id]);
  const { data: yields = [] } = useData(() => yieldHistory(id), [id]);
  const { data: settings } = useData(getSettings);
  const { data: tasks = [] } = useData(() => listTasks({ treeId: id }), [id]);
  const { data: polTrees = [] } = useData(pollinationTrees);
  const pollination = pollinationWarnings(polTrees).find((w) => w.tree_id === id);

  const [yieldOpen, setYieldOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [editLog, setEditLog] = useState<CareLog | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);

  if (!tree) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Baum' }} />
        <T muted>{loading ? 'Lädt …' : 'Baum nicht gefunden.'}</T>
      </Screen>
    );
  }

  // Mit Cloud-Konto setzt der Server den eigenen Namen (user_name) – sonst doppelt gezählt
  const author = settings ? authorWithSelf(settings, null) : null;

  async function quickLog(type: LogType) {
    const logId = await addLog({ tree_id: id, type, date: todayIso(), author });
    toast({ message: `${logTypeDef(type).label} gespeichert`, actionLabel: 'Rückgängig', onAction: () => deleteLogs([logId]) });
  }

  async function saveYield(bonitur: number | null, amount: number | null, unit: HarvestUnit, year: number) {
    // Nachgetragene Vorjahre bekommen ein einheitliches Datum (App und Web)
    const date = year === new Date().getFullYear() ? todayIso() : backdatedYieldDate(year);
    const kg = harvestToKg(amount, unit);
    const logId = await addLog({ tree_id: id, type: 'ertrag', date, bonitur, kg, amount, unit: amount != null ? unit : null, author });
    setYieldOpen(false);
    const parts = [bonitur != null ? `Behang ${bonitur}` : null, amount != null ? formatHarvest({ kg, amount, unit }) : null, String(year)].filter(Boolean).join(', ');
    toast({ message: `Ertrag gespeichert (${parts})`, actionLabel: 'Rückgängig', onAction: () => deleteLogs([logId]) });
  }

  function addPhoto(kind: PhotoKind) {
    setPhotoOpen(false);
    askPhotoSource(async (src) => {
      const ids = await capturePhotos(src, { tree_id: id, kind });
      if (ids.length) {
        toast({ message: `${ids.length === 1 ? 'Foto' : `${ids.length} Fotos`} gespeichert (${photoKindLabel(kind)})` });
      }
    });
  }

  const title = `Baum ${tree.label ?? ''}`.trim();
  const editable = canEdit(tree);
  const lastYear = yields.length ? yields[yields.length - 1] : null;

  return (
    <Screen>
      <Stack.Screen
        options={{
          title,
          headerRight: () => !editable ? null : (
            <Pressable onPress={() => router.push(`/tree/${id}/edit`)} accessibilityLabel="Profil bearbeiten" style={{ padding: space.sm }}>
              <Icon name="pencil" size={28} color={colors.primaryDark} />
            </Pressable>
          ),
        }}
      />

      {/* Kopf */}
      <View style={{ gap: space.xs }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T muted>{tree.meadow_name ?? 'Ohne Fläche'}</T>
          <View style={styles.idBadge} accessibilityLabel={`Baum-ID ${tree.short_id}`}>
            <Icon name="qrcode" size={18} color={colors.text} />
            <Text style={styles.idText}>{tree.short_id}</Text>
          </View>
        </Row>
        <T bold size={font.h1}>
          {tree.varieties || 'Sorte noch nicht erfasst'}
        </T>
        <Row wrap gap={space.sm}>
          <Badge label={speciesDef(tree.species).label} color={colors.text} bg={colors.surfaceAlt} icon={speciesDef(tree.species).icon} />
          <StatusBadge status={tree.worst_status} />
          {tree.tree_status !== 'lebend' ? (
            <Badge
              label={`${treeStatusDef(tree.tree_status).label}${tree.status_date ? ` (${tree.status_date.slice(0, 4)})` : ''}`}
              color={treeStatusDef(tree.tree_status).gone ? colors.textMuted : colors.warn}
              bg={treeStatusDef(tree.tree_status).gone ? colors.surfaceAlt : colors.warnSoft}
              icon={treeStatusDef(tree.tree_status).gone ? 'grave-stone' : 'alert-outline'}
            />
          ) : null}
          {tree.ripening_months.length ? <T muted size={font.small}>Pflückreife: {[...new Set(tree.ripening_months)].map((m) => MONTHS[m - 1]).join(', ')}</T> : null}
        </Row>
        <LastActivity label="Letzter Schnitt" date={tree.last_cut} />
        {tree.owner_name ? (
          <Badge label={`geteilt von ${tree.owner_name}${tree.role === 'read' ? ' · nur lesen' : ''}`} color={colors.info} bg={colors.infoSoft} icon="account-multiple-outline" />
        ) : null}
        {tree.pick_allowed ? <Badge label="Selbstpflücken erlaubt" color={colors.accent} bg={colors.accentSoft} icon="hand-heart-outline" /> : null}
      </View>

      {isNew && !grafts.length && editable ? (
        <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primary }}>
          <T bold>Baum angelegt ✓</T>
          <T>Als Nächstes die Sorte erfassen – auch „unbestimmt“ ist ein gültiger Status.</T>
          <Button title="Sorte erfassen" icon="food-apple-outline" onPress={() => router.push(`/tree/${id}/variety/new`)} />
        </Card>
      ) : null}

      {pollination ? (
        <Card style={{ backgroundColor: colors.warnSoft, borderColor: colors.warn }}>
          <Row>
            <Icon name="bee-flower" color={colors.warn} />
            <T bold style={{ flex: 1, color: colors.warn }}>
              Befruchter-Hinweis
            </T>
          </Row>
          <T size={font.small}>{pollinationHint(pollination)}</T>
        </Card>
      ) : null}

      {/* Schnellerfassung */}
      {editable ? (
      <>
      <SectionTitle>Erfassen</SectionTitle>
      <View style={styles.tiles}>
        {LOG_TYPES.filter((l) => l.quick).map((l) => (
          <ActionTile key={l.value} icon={l.icon} label={l.short} sub="heute" onPress={() => quickLog(l.value)} />
        ))}
        <ActionTile icon="basket-outline" label="Ernte" sub={lastYear ? `${lastYear.year}: ${lastYear.bonitur ?? '–'}` : 'Bonitur 0–5'} onPress={() => setYieldOpen(true)} tone="primary" />
        <ActionTile icon="camera" label="Foto" sub="vorher / nachher …" onPress={() => setPhotoOpen(true)} tone="primary" />
      </View>
      <Button title="Andere Maßnahme / mit Notiz" icon="playlist-plus" variant="secondary" onPress={() => setMoreOpen(true)} />
      </>
      ) : null}

      {/* Sorten */}
      <SectionTitle right={editable ? <Button title="Sorte" icon="plus" variant="ghost" compact onPress={() => router.push(`/tree/${id}/variety/new`)} /> : null}>
        Sorten {grafts.length > 1 ? `(${grafts.length} – Mehrsortenbaum)` : ''}
      </SectionTitle>
      {grafts.length === 0 ? <T muted>Noch keine Sorte erfasst.</T> : null}
      {grafts.map((g) => {
        const s = statusDef(g.status);
        return (
          <Card key={g.id} onPress={() => router.push(`/tree/${id}/variety/${g.id}`)} style={{ borderLeftWidth: 6, borderLeftColor: s.color }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T bold size={font.title} style={{ flex: 1 }} numberOfLines={2}>
                {g.variety_name ?? g.working_name ?? 'Unbestimmte Sorte'}
              </T>
              <StatusBadge status={g.status} />
            </Row>
            {g.variety_name && g.working_name ? <T muted>Arbeitsname: {g.working_name}</T> : null}
            <T muted size={font.small}>
              {[g.is_main ? 'Hauptsorte' : null, g.crown_section, g.graft_year ? `veredelt ${g.graft_year}` : null, g.determined_by ? `bestimmt von ${g.determined_by}` : null, g.determined_at ? formatDate(g.determined_at) : null]
                .filter(Boolean)
                .join(' · ') || 'Tippen für Details & Bestimmung'}
            </T>
          </Card>
        );
      })}

      {/* Pflegeplanung */}
      <TaskList tasks={tasks} treeId={id} canAdd={editable} emptyText="Keine geplanten Maßnahmen für diesen Baum." />

      {/* Ertrag */}
      <SectionTitle>Ertrag & Alternanz</SectionTitle>
      <Card>
        <YieldChart data={yields} />
      </Card>

      {/* Fotos */}
      <SectionTitle right={photos.length ? <Button title="Zeitstrahl" icon="timeline-clock-outline" variant="ghost" compact onPress={() => router.push(`/tree/${id}/photos`)} /> : null}>
        Fotos
      </SectionTitle>
      {photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {photos.slice(0, 10).map((p) => (
            <PhotoThumb key={p.id} photo={p} size={112} label={`${photoKindLabel(p.kind)} · ${formatDate(p.taken_at)}`} onPress={() => router.push(`/tree/${id}/photos?open=${p.id}`)} />
          ))}
        </ScrollView>
      ) : (
        <T muted>Noch keine Fotos. Tipp: Nach dem Schnitt ein „Nachher“-Foto – beim nächsten Winterschnitt Gold wert.</T>
      )}

      {/* Profil */}
      <SectionTitle right={editable ? <Button title="Bearbeiten" icon="pencil" variant="ghost" compact onPress={() => router.push(`/tree/${id}/edit`)} /> : null}>Profil</SectionTitle>
      <Card>
        <KeyValue k="Obstart" v={speciesDef(tree.species).label} />
        <KeyValue k="Pflanzjahr" v={formatPlantingYear(tree.planting_year, tree.planting_year_estimated)} />
        <KeyValue k="Stammform" v={stemFormLabel(tree.stem_form)} />
        {tree.crown_form ? <KeyValue k="Kronenform" v={crownFormLabel(tree.crown_form)} /> : null}
        <KeyValue k="Unterlage" v={tree.rootstock || '–'} />
        <KeyValue
          k="Position"
          v={tree.lat == null ? 'nicht gesetzt' : tree.position_source === 'gps' ? `GPS ±${tree.gps_accuracy ?? '?'} m` : 'manuell auf Luftbild'}
        />
        {tree.sponsorship ? <KeyValue k="Patenschaft" v={tree.sponsorship} /> : null}
        {tree.notes ? (
          <View style={{ paddingTop: space.xs }}>
            <T muted>Notizen</T>
            <T>{tree.notes}</T>
          </View>
        ) : null}
        <Row gap={space.sm} wrap>
          {tree.lat != null ? (
            <Button title="Auf Karte" icon="map-marker" variant="secondary" compact onPress={() => goToMap({ focusTree: id })} style={{ flex: 1 }} />
          ) : null}
          {editable ? (
            <Button
              title={tree.lat == null ? 'Position setzen' : 'Position korrigieren'}
              icon="crosshairs"
              variant="secondary"
              compact
              onPress={() => goToMap({ placeTree: id })}
              style={{ flex: 1 }}
            />
          ) : null}
        </Row>
      </Card>

      <SectionTitle right={editable ? <Button title="Bearbeiten" icon="pencil" variant="ghost" compact onPress={() => router.push(`/tree/${id}/edit`)} /> : null}>Zustand & Kataster</SectionTitle>
      <Card>
        <ConditionView tree={tree} />
      </Card>

      {/* Verlauf */}
      <SectionTitle>Verlauf</SectionTitle>
      {logs.length === 0 ? <T muted>Noch keine Einträge.</T> : null}
      {logs.slice(0, 50).map((l) => {
        const def = logTypeDef(l.type);
        return (
          <Pressable
            key={l.id}
            onPress={() => editable && setEditLog(l)}
            style={({ pressed }) => [styles.logRow, pressed && { opacity: 0.7 }]}
            accessibilityRole={editable ? 'button' : undefined}
            accessibilityHint={editable ? 'Tippen zum Bearbeiten oder Löschen' : undefined}>
            <View style={styles.logIcon}>
              <Icon name={def.icon} size={24} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <T bold>
                {def.label}
                {l.bonitur != null ? ` · Behang ${l.bonitur} (${BONITUR[l.bonitur]?.label})` : ''}
                {l.kg != null || l.amount != null ? ` · ${formatHarvest(l)}` : ''}
              </T>
              <T muted size={font.small}>
                {formatDate(l.date)}
                {l.author ? ` · ${l.author}` : ''}
                {l.duration_min ? ` · ${l.duration_min} min` : ''}
              </T>
              {l.notes ? <T size={font.small}>{l.notes}</T> : null}
            </View>
            {editable ? <Icon name="pencil-outline" size={22} color={colors.textMuted} /> : null}
          </Pressable>
        );
      })}
      {logs.length && editable ? (
        <T muted size={13}>
          Auf einen Eintrag tippen, um ihn zu bearbeiten oder zu löschen.
        </T>
      ) : null}

      {tree.owner_id && settings?.accountId && tree.owner_id !== settings.accountId ? (
        <ForeignContentActions item={{ target: { type: 'tree', id }, label: 'Dieser Baum', path: `/app/trees/${id}` }} person={{ id: tree.owner_id, name: tree.owner_name ?? 'Diese Person' }} />
      ) : null}

      <YieldSheet visible={yieldOpen} onClose={() => setYieldOpen(false)} onSave={saveYield} />
      <PhotoKindSheet visible={photoOpen} onClose={() => setPhotoOpen(false)} onPick={addPhoto} />
      <LogSheet
        key={moreOpen ? 'new-open' : 'new'}
        visible={moreOpen}
        initial={null}
        onClose={() => setMoreOpen(false)}
        onSave={async (data) => {
          const logId = await addLog({ tree_id: id, author, ...data });
          setMoreOpen(false);
          toast({ message: `${logTypeDef(data.type).label} gespeichert`, actionLabel: 'Rückgängig', onAction: () => deleteLogs([logId]) });
        }}
      />
      <LogSheet
        key={editLog?.id ?? 'edit'}
        visible={!!editLog}
        initial={editLog}
        onClose={() => setEditLog(null)}
        onSave={async (data) => {
          if (!editLog) return;
          await updateLog(editLog.id, data);
          setEditLog(null);
          toast({ message: 'Eintrag aktualisiert' });
        }}
        onDelete={() => {
          const log = editLog;
          if (!log) return;
          confirmDestructive('Eintrag löschen?', `${logTypeDef(log.type).label} vom ${formatDate(log.date)}`, 'Löschen', async () => {
            await deleteLogs([log.id]);
            setEditLog(null);
            // Rückgängig als Neuanlage: Eine bereits synchronisierte Löschung lässt sich in der Cloud
            // nicht zurücknehmen (Löschung hat Vorrang), ein neuer Eintrag aber schon.
            toast({ message: 'Eintrag gelöscht', actionLabel: 'Rückgängig', onAction: () => restoreLogAsNew(log) });
          });
        }}
      />
    </Screen>
  );
}

function YieldSheet({ visible, onClose, onSave }: { visible: boolean; onClose: () => void; onSave: (bonitur: number | null, amount: number | null, unit: HarvestUnit, year: number) => void }) {
  const thisYear = new Date().getFullYear();
  const [kg, setKg] = useState<number | null>(null);
  const [unit, setUnit] = useState<HarvestUnit>('kg');
  const [showKg, setShowKg] = useState(false);
  const [year, setYear] = useState(thisYear);
  const u = harvestUnitDef(unit);
  return (
    <Sheet visible={visible} onClose={onClose} title="Ernte / Behang erfassen">
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <ChoiceGroup options={Array.from({ length: 6 }, (_, i) => thisYear - i).map((y) => ({ value: y, label: String(y) }))} value={year} onChange={(v) => v && setYear(v)} />
      </ScrollView>
      <T muted>Behang einschätzen – ein Tipp speichert.</T>
      <BoniturPicker onPick={(b) => onSave(b, showKg ? kg : null, unit, year)} />
      {showKg ? (
        <Field label="Erntemenge (optional)" hint={u.value !== 'kg' ? `${u.hint} – wird für die Auswertung in kg umgerechnet` : undefined}>
          <ChoiceGroup options={HARVEST_UNITS.map((h) => ({ value: h.value, label: h.label }))} value={unit} onChange={(v) => v && setUnit(v)} />
          <NumberStepper value={kg} onChange={setKg} step={u.value === 'kg' ? 5 : 1} min={0} placeholder="Menge" suffix={u.short} />
          {kg != null && unit !== 'kg' ? <T muted size={font.small}>{formatHarvest({ kg: harvestToKg(kg, unit), amount: kg, unit })}</T> : null}
          <Button title="Nur Menge speichern" variant="secondary" onPress={() => onSave(null, kg, unit, year)} disabled={kg == null} />
        </Field>
      ) : (
        <Button title="Zusätzlich Erntemenge eintragen" icon="scale" variant="ghost" onPress={() => setShowKg(true)} />
      )}
    </Sheet>
  );
}

function PhotoKindSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (k: PhotoKind) => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Was wird fotografiert?">
      <View style={styles.tiles}>
        {PHOTO_KINDS.filter((k) => !k.determination).map((k) => (
          <ActionTile key={k.value} icon={k.icon} label={k.label} onPress={() => onPick(k.value)} tone={k.value === 'nachher' ? 'primary' : 'default'} />
        ))}
      </View>
      <T muted size={font.small}>
        Bestimmungsfotos (Frucht, Längs- und Querschnitt, Kelch, Stiel, Blüte, Blatt, Habitus) findest du direkt bei der jeweiligen Sorte.
      </T>
    </Sheet>
  );
}

type LogDraft = { type: LogType; date: string; notes: string | null; duration_min: number | null; bonitur: number | null; kg: number | null; amount: number | null; unit: HarvestUnit | null };

/** Anlegen („Andere Maßnahme“) und Bearbeiten/Löschen bestehender Verlaufseinträge. */
function LogSheet({
  visible,
  initial,
  onClose,
  onSave,
  onDelete,
}: {
  visible: boolean;
  initial: CareLog | null;
  onClose: () => void;
  onSave: (d: LogDraft) => void;
  onDelete?: () => void;
}) {
  const editing = !!initial;
  const [type, setType] = useState<LogType>(initial?.type ?? 'erhaltungsschnitt');
  const [dateText, setDateText] = useState(initial ? formatDate(initial.date) : '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [duration, setDuration] = useState<number | null>(initial?.duration_min ?? null);
  const [bonitur, setBonitur] = useState<number | null>(initial?.bonitur ?? null);
  // Menge in der gewählten Einheit (ohne Einheit: kg)
  const [unit, setUnit] = useState<HarvestUnit>((initial?.unit as HarvestUnit) ?? 'kg');
  const [kg, setKg] = useState<number | null>(initial?.unit ? (initial.amount ?? null) : (initial?.kg ?? null));
  const date = dateText.trim() ? parseGermanDate(dateText) : todayIso();
  const isYield = type === 'ertrag';
  const types = LOG_TYPES.filter((l) => editing || l.value !== 'ertrag');

  return (
    <Sheet visible={visible} onClose={onClose} title={editing ? 'Eintrag bearbeiten' : 'Maßnahme erfassen'}>
      <Field label="Art">
        <ChoiceGroup options={types.map((l) => ({ value: l.value, label: l.short, icon: l.icon }))} value={type} onChange={(v) => v && setType(v)} />
      </Field>
      <Field label="Datum" hint={editing ? 'Format: TT.MM.JJJJ' : 'Leer = heute. Format: TT.MM.JJJJ'}>
        <Input value={dateText} onChangeText={setDateText} placeholder={formatDate(todayIso())} keyboardType="numbers-and-punctuation" />
      </Field>
      {isYield ? (
        <>
          <Field label="Behang (Bonitur)">
            <BoniturPicker value={bonitur} onPick={(b) => setBonitur(bonitur === b ? null : b)} />
          </Field>
          <Field label="Erntemenge (optional)" hint={unit !== 'kg' ? harvestUnitDef(unit).hint : undefined}>
            <ChoiceGroup options={HARVEST_UNITS.map((h) => ({ value: h.value, label: h.label }))} value={unit} onChange={(v) => v && setUnit(v)} />
            <NumberStepper value={kg} onChange={setKg} step={unit === 'kg' ? 5 : 1} min={0} placeholder="–" suffix={harvestUnitDef(unit).short} />
          </Field>
        </>
      ) : (
        <Field label="Dauer (Minuten, optional)">
          <NumberStepper value={duration} onChange={setDuration} step={15} min={0} placeholder="–" suffix="min" />
        </Field>
      )}
      <Field label="Notiz">
        <DictationInput value={notes} onChangeText={setNotes} placeholder="z. B. Krebsstelle am Südast ausgeschnitten" />
      </Field>
      {dateText.trim() && !date ? <T style={{ color: colors.accent }}>Datum bitte als TT.MM.JJJJ eingeben.</T> : null}
      <Button
        title="Speichern"
        icon="check-bold"
        big
        disabled={!date || (isYield && bonitur == null && kg == null)}
        onPress={() =>
          onSave({
            type,
            date: date!,
            notes: notes.trim() || null,
            duration_min: isYield ? null : duration,
            bonitur: isYield ? bonitur : null,
            kg: isYield ? harvestToKg(kg, unit) : null,
            amount: isYield && unit !== 'kg' ? kg : null,
            unit: isYield && unit !== 'kg' ? unit : null,
          })
        }
      />
      {onDelete ? <Button title="Eintrag löschen" icon="delete-outline" variant="danger" onPress={onDelete} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  idBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 2, borderColor: colors.text, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: colors.surface },
  idText: { fontSize: font.label, fontWeight: '800', letterSpacing: 1.5, fontFamily: 'monospace', color: colors.text },
  logRow: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', backgroundColor: colors.surface, borderRadius: radius.md, padding: space.md, borderWidth: 1, borderColor: colors.border },
  logIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
