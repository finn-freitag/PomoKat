import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatDistance } from '@pomokat/shared';
import { BONITUR, isGoneStatus, speciesDef, statusDef, treeStatusDef } from '@/domain/constants';
import type { DeterminationStatus, Photo, TreeSummary } from '@/domain/types';
import { formatDate, relativeFromNow } from '@/lib/date';
import type { YieldYear } from '@/db/repo';
import { colors, font, radius, space, touch } from '@/theme';
import { PhotoImage } from './PhotoImage';
import { Badge, haptic, Icon, Row, T } from './ui';

export function StatusBadge({ status }: { status: DeterminationStatus | null }) {
  if (!status) return <Badge label="Keine Sorte" color={colors.textMuted} bg={colors.surfaceAlt} icon="minus-circle-outline" />;
  const s = statusDef(status);
  return <Badge label={s.label} color={s.color} bg={s.soft} icon={s.icon} />;
}

/** Bonitur-Auswahl 0–5: sechs große Felder, ein Tipp speichert. */
export function BoniturPicker({ value, onPick }: { value?: number | null; onPick: (v: number) => void }) {
  return (
    <View style={styles.bonGrid}>
      {BONITUR.map((b) => {
        const sel = value === b.value;
        return (
          <Pressable
            key={b.value}
            accessibilityRole="button"
            accessibilityLabel={`Bonitur ${b.value}: ${b.label}`}
            onPress={() => {
              haptic('success');
              onPick(b.value);
            }}
            style={({ pressed }) => [styles.bonBtn, sel && styles.bonSel, pressed && { opacity: 0.7 }]}>
            <Text style={[styles.bonNum, sel && { color: '#fff' }]}>{b.value}</Text>
            <Text style={[styles.bonLabel, sel && { color: '#fff' }]} numberOfLines={1}>
              {b.label}
            </Text>
            <View style={styles.bonDots}>
              {Array.from({ length: 5 }).map((_, i) => (
                <View key={i} style={[styles.dot, { backgroundColor: i < b.value ? (sel ? '#fff' : colors.accent) : 'transparent', borderColor: sel ? '#fff' : colors.accent }]} />
              ))}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Ertragsverlauf: Balken = Bonitur je Jahr (Alternanz auf einen Blick), kg als Zusatz. */
export function YieldChart({ data }: { data: YieldYear[] }) {
  if (!data.length) return <T muted>Noch keine Ertragsdaten. Tipp auf „Ertrag“, um den Behang zu erfassen.</T>;
  const thisYear = new Date().getFullYear();
  const from = Math.min(data[0].year, thisYear - 5);
  const years = Array.from({ length: thisYear - from + 1 }, (_, i) => from + i).slice(-10);
  const byYear = new Map(data.map((d) => [d.year, d]));
  const maxKg = Math.max(1, ...data.map((d) => d.kg ?? 0));
  return (
    <View>
      <View style={styles.chart} accessibilityLabel="Ertragsverlauf">
        {years.map((y) => {
          const d = byYear.get(y);
          const val = d?.bonitur ?? (d?.kg != null ? (d.kg / maxKg) * 5 : null);
          return (
            <View key={y} style={styles.barCol}>
              <Text style={styles.barVal}>{d?.bonitur ?? (d?.kg != null ? `${Math.round(d.kg)}` : '')}</Text>
              <View style={styles.barTrack}>
                {val != null ? <View style={[styles.bar, { height: `${Math.max(4, (val / 5) * 100)}%`, backgroundColor: val >= 4 ? colors.primary : val >= 2 ? '#7FA65A' : colors.accent }]} /> : <View style={styles.noData} />}
              </View>
              <Text style={styles.barYear}>{String(y).slice(2)}</Text>
            </View>
          );
        })}
      </View>
      <T muted size={13}>
        Balken = Behang 0–5 (Zahl darüber). Ohne Bonitur wird kg relativ dargestellt.
      </T>
    </View>
  );
}

export function TreeRow({
  t,
  onPress,
  selected,
  selectMode,
  distanceM,
}: {
  t: TreeSummary;
  onPress: () => void;
  selected?: boolean;
  selectMode?: boolean;
  distanceM?: number | null;
}) {
  return (
    <Pressable
      onPress={() => {
        haptic();
        onPress();
      }}
      accessibilityRole="button"
      style={({ pressed }) => [styles.treeRow, isGoneStatus(t.tree_status) && { opacity: 0.6 }, selected && { borderColor: colors.primary, backgroundColor: colors.primarySoft }, pressed && { opacity: 0.7 }]}>
      {selectMode ? (
        <Icon name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'} size={34} color={selected ? colors.primary : colors.textMuted} />
      ) : (
        <View style={[styles.treeNum, t.worst_status && { backgroundColor: statusDef(t.worst_status).soft, borderColor: statusDef(t.worst_status).color }]}>
          <Text style={styles.treeNumText} numberOfLines={1}>
            {t.label ?? '?'}
          </Text>
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <T bold numberOfLines={1}>
          {t.varieties || 'Sorte noch nicht erfasst'}
        </T>
        <T muted size={font.small} numberOfLines={2}>
          {[
            t.tree_status && t.tree_status !== 'lebend' ? treeStatusDef(t.tree_status).label : null,
            t.species && t.species !== 'apfel' ? speciesDef(t.species).label : null,
            t.meadow_name ?? 'ohne Fläche',
            `Schnitt: ${relativeFromNow(t.last_cut)}`,
            t.owner_name ? `geteilt von ${t.owner_name}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </T>
      </View>
      {distanceM != null ? (
        <View style={styles.distPill}>
          <Text style={styles.distText}>{formatDistance(distanceM)}</Text>
        </View>
      ) : null}
      {t.pick_allowed ? <Icon name="hand-heart-outline" size={24} color={colors.accent} /> : null}
      {!selectMode ? <Icon name="chevron-right" size={28} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

export function PhotoThumb({ photo, size = 96, onPress, label }: { photo: Photo; size?: number; onPress?: () => void; label?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="imagebutton" accessibilityLabel={label ?? 'Foto'} style={{ width: size, gap: 2 }}>
      <PhotoImage photo={photo} style={{ width: size, height: size, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt }} />
      {label ? (
        <Text style={{ fontSize: 12, color: colors.textMuted }} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
      {photo.upload_status === 'pending' ? (
        <View style={styles.pendingDot} accessibilityLabel="Upload ausstehend">
          <Icon name="cloud-upload-outline" size={14} color="#fff" />
        </View>
      ) : null}
    </Pressable>
  );
}

export function LastActivity({ date, label }: { date: string | null; label: string }) {
  return (
    <Row gap={6}>
      <T muted size={font.small}>
        {label}:
      </T>
      <T size={font.small} bold>
        {date ? `${formatDate(date)} (${relativeFromNow(date)})` : 'nie'}
      </T>
    </Row>
  );
}

const styles = StyleSheet.create({
  bonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  bonBtn: { flexBasis: '31%', flexGrow: 1, minHeight: 96, borderRadius: radius.md, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 2, padding: space.xs },
  bonSel: { backgroundColor: colors.primary, borderColor: colors.primaryDark },
  bonNum: { fontSize: font.huge, fontWeight: '900', color: colors.text, lineHeight: font.huge + 4 },
  bonLabel: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  bonDots: { flexDirection: 'row', gap: 3 },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 150, gap: 6, marginBottom: space.sm },
  barCol: { flex: 1, alignItems: 'center', height: '100%' },
  barVal: { fontSize: 13, fontWeight: '700', color: colors.text, height: 18 },
  barTrack: { flex: 1, width: '80%', justifyContent: 'flex-end', backgroundColor: colors.surfaceAlt, borderRadius: 4, overflow: 'hidden' },
  bar: { width: '100%', borderRadius: 4 },
  noData: { height: 2, backgroundColor: colors.border },
  barYear: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  treeRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 2, borderColor: colors.border, paddingHorizontal: space.md, minHeight: touch.big },
  treeNum: { minWidth: 48, height: 48, borderRadius: 24, borderWidth: 2.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, paddingHorizontal: 4 },
  treeNumText: { fontSize: font.label, fontWeight: '800', color: colors.text },
  distPill: { backgroundColor: colors.primarySoft, borderColor: colors.primary, borderWidth: 1.5, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  distText: { fontSize: 13, fontWeight: '800', color: colors.primaryDark },
  pendingDot: { position: 'absolute', top: 4, right: 4, backgroundColor: colors.info, borderRadius: 10, padding: 3 },
});
