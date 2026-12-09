import { useState } from 'react';
import { View } from 'react-native';

import {
  careStateLabel,
  DAMAGE_GRADES,
  DAMAGE_TYPES,
  damageEntries,
  formatMeasure,
  HABITAT_FEATURES,
  habitatList,
  MEASURE_FIELDS,
  MEASURE_LIMITS,
  treeStatusDef,
  vitalityLabel,
} from '@/domain/constants';
import type { Damages, DamageType, HabitatFeature, Tree } from '@/domain/types';
import { formatDate, parseGermanDate } from '@/lib/date';
import { colors, font, space } from '@/theme';
import { Badge, Chip, Field, Input, KeyValue, Row, T } from './ui';

type MeasureField = (typeof MEASURE_FIELDS)[number];

/** Zahl aus einer Eingabe (Dezimalkomma erlaubt); leer → null, ungültig → undefined. */
export function parseNumberInput(s: string): number | null | undefined {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

function MeasureInput({ field, value, onChange }: { field: MeasureField; value: number | null; onChange: (v: number | null) => void }) {
  const l = MEASURE_LIMITS[field];
  const [text, setText] = useState(value == null ? '' : String(value).replace('.', ','));
  const n = parseNumberInput(text);
  const invalid = n === undefined || (n != null && (n < l.min || n > l.max));
  return (
    <Field label={`${l.label} (${l.unit})`} hint={invalid ? `Bitte ${l.min}–${l.max} ${l.unit}` : l.hint || undefined}>
      <Input
        value={text}
        keyboardType="decimal-pad"
        placeholder="–"
        style={invalid ? { borderColor: colors.accent } : undefined}
        onChangeText={(v) => {
          setText(v);
          const x = parseNumberInput(v);
          if (x !== undefined && (x == null || (x >= l.min && x <= l.max))) onChange(x);
        }}
      />
    </Field>
  );
}

/**
 * Datumseingabe TT.MM.JJJJ (auch JJJJ-MM-TT). Übernommen wird nur ein gültiges
 * Datum oder leer – ein ungültiger Wert würde sonst beim Sync abgelehnt.
 */
export function DateInput({ label, value, onChange }: { label: string; value: string | null; onChange: (iso: string | null) => void }) {
  const [text, setText] = useState(value ? formatDate(value) : '');
  const parsed = text.trim() ? parseGermanDate(text) : null;
  const invalid = !!text.trim() && !parsed;
  return (
    <Field label={label} hint={invalid ? 'Bitte als TT.MM.JJJJ eingeben' : 'TT.MM.JJJJ'}>
      <Input
        value={text}
        placeholder={formatDate(new Date().toISOString().slice(0, 10))}
        style={invalid ? { borderColor: colors.accent } : undefined}
        onChangeText={(v) => {
          setText(v);
          if (!v.trim()) onChange(null);
          else {
            const iso = parseGermanDate(v);
            if (iso) onChange(iso);
          }
        }}
      />
    </Field>
  );
}

type MeasureValue = Pick<Tree, MeasureField | 'measured_at'>;

/** Kataster-Maße; beim ersten Eintrag wird das Messdatum auf heute gesetzt. */
export function MeasureFields({ value, onChange }: { value: MeasureValue; onChange: (patch: Partial<MeasureValue>) => void }) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <View style={{ gap: space.md }}>
      {MEASURE_FIELDS.map((f) => (
        <MeasureInput key={f} field={f} value={value[f]} onChange={(v) => onChange({ [f]: v, ...(value.measured_at ? {} : { measured_at: today }) })} />
      ))}
      <DateInput key={value.measured_at ? 'set' : 'empty'} label="Gemessen am" value={value.measured_at} onChange={(v) => onChange({ measured_at: v })} />
    </View>
  );
}

/** Schäden: Mehrfachauswahl, je Schaden ein Schweregrad (Mistel: Befallsgrad), Hinweis bei Feuerbrand. */
export function DamageEditor({ value, onChange }: { value: Damages | null; onChange: (v: Damages | null) => void }) {
  const d = value ?? {};
  const set = (k: DamageType, grade: number | null) => {
    const next: Damages = { ...d };
    if (grade == null) delete next[k];
    else next[k] = grade;
    onChange(Object.keys(next).length ? next : null);
  };
  return (
    <View style={{ gap: space.md }}>
      <Row wrap gap={space.sm}>
        {DAMAGE_TYPES.map((t) => (
          <Chip key={t.value} label={t.label} selected={d[t.value] != null} onPress={() => set(t.value, d[t.value] != null ? null : 1)} />
        ))}
      </Row>
      {DAMAGE_TYPES.filter((t) => d[t.value] != null).map((t) => (
        <View key={t.value} style={{ gap: space.xs }}>
          <T bold>
            {t.label} – {t.gradeLabel ?? 'Schweregrad'}
          </T>
          <Row wrap gap={space.sm}>
            {DAMAGE_GRADES.map((g) => (
              <Chip key={g.value} label={g.label} color={colors.accent} selected={d[t.value] === g.value} onPress={() => set(t.value, g.value)} />
            ))}
          </Row>
          {t.hint ? (
            <T muted size={font.small}>
              {t.hint}
            </T>
          ) : null}
          {t.notice ? <Notice text={t.notice} /> : null}
        </View>
      ))}
    </View>
  );
}

export function Notice({ text }: { text: string }) {
  return (
    <View style={{ backgroundColor: colors.warnSoft, borderColor: colors.warn, borderWidth: 2, borderRadius: 12, padding: space.md }}>
      <T style={{ color: colors.warn }}>{text}</T>
    </View>
  );
}

export function HabitatEditor({ value, onChange }: { value: HabitatFeature[] | null; onChange: (v: HabitatFeature[] | null) => void }) {
  const set = new Set(value ?? []);
  const toggle = (h: HabitatFeature) => {
    if (set.has(h)) set.delete(h);
    else set.add(h);
    const next = HABITAT_FEATURES.map((f) => f.value).filter((v) => set.has(v));
    onChange(next.length ? next : null);
  };
  return (
    <Row wrap gap={space.sm}>
      {HABITAT_FEATURES.map((f) => (
        <Chip key={f.value} label={f.label} selected={set.has(f.value)} onPress={() => toggle(f.value)} />
      ))}
    </Row>
  );
}

/** Anzeige von Zustand, Maßen, Schäden und Habitat im Baumprofil. */
export function ConditionView({ tree }: { tree: Tree }) {
  const damages = damageEntries(tree.damages);
  const habitat = habitatList(tree.habitat);
  const st = treeStatusDef(tree.tree_status);
  return (
    <View style={{ gap: space.sm }}>
      <KeyValue k="Status" v={`${st.label}${tree.status_date ? ` seit ${formatDate(tree.status_date)}` : ''}`} />
      <KeyValue k="Vitalität" v={tree.vitality != null ? `${tree.vitality} · ${vitalityLabel(tree.vitality)}` : '–'} />
      <KeyValue k="Pflegezustand" v={careStateLabel(tree.care_state)} />
      {MEASURE_FIELDS.map((f) => (tree[f] != null ? <KeyValue key={f} k={MEASURE_LIMITS[f].label} v={formatMeasure(f, tree[f])} /> : null))}
      {tree.measured_at ? <KeyValue k="Gemessen am" v={formatDate(tree.measured_at)} /> : null}
      {damages.length ? (
        <Row wrap gap={space.xs}>
          {damages.map(({ def, grade }) => (
            <Badge key={def.value} label={`${def.label}: ${DAMAGE_GRADES.find((g) => g.value === grade)?.label ?? grade}`} color={colors.warn} bg={colors.warnSoft} />
          ))}
        </Row>
      ) : null}
      {tree.damages?.feuerbrand ? <Notice text={damages.find((x) => x.def.value === 'feuerbrand')?.def.notice ?? ''} /> : null}
      {habitat.length ? (
        <Row wrap gap={space.xs}>
          {habitat.map((h) => (
            <Badge key={h.value} label={h.label} color={colors.primary} bg={colors.primarySoft} />
          ))}
        </Row>
      ) : null}
    </View>
  );
}
