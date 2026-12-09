import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName } from '@/domain/constants';
import { colors, font, radius, space, touch } from '@/theme';

export function Icon({ name, size = 26, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  return <MaterialCommunityIcons name={name} size={size} color={color} />;
}

export function haptic(kind: 'light' | 'success' | 'warning' = 'light') {
  if (Platform.OS === 'web') return;
  if (kind === 'light') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  else Haptics.notificationAsync(kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
}

/** Bestätigungsdialog für destruktive Aktionen (nativ: Alert, Web: confirm). */
export function confirmDestructive(title: string, message: string, okLabel: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Abbrechen', style: 'cancel' },
    { text: okLabel, style: 'destructive', onPress: onOk },
  ]);
}

// ───────────── Layout ─────────────

export function Screen({ children, scroll = true, padded = true, footer }: { children: ReactNode; scroll?: boolean; padded?: boolean; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const content = padded ? { padding: space.lg, gap: space.lg } : undefined;
  return (
    <View style={styles.screen}>
      {scroll ? (
        <ScrollView contentContainerStyle={[content, { paddingBottom: (footer ? space.lg : insets.bottom + space.xxl) }]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, content]}>{children}</View>
      )}
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>{footer}</View> : null}
    </View>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed, style]} accessibilityRole="button">
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {children}
      </Text>
      {right}
    </View>
  );
}

export function Row({ children, gap = space.sm, style, wrap }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; wrap?: boolean }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap, flexWrap: wrap ? 'wrap' : 'nowrap' }, style]}>{children}</View>;
}

export function T({ children, style, muted, bold, size, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; muted?: boolean; bold?: boolean; size?: number; numberOfLines?: number }) {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[{ fontSize: size ?? font.body, color: muted ? colors.textMuted : colors.text, fontWeight: bold ? '700' : '400' }, style]}>
      {children}
    </Text>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.border, marginVertical: space.xs }} />;
}

// ───────────── Buttons ─────────────

type BtnVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'accent';

export function Button({
  title,
  onPress,
  icon,
  variant = 'primary',
  big,
  disabled,
  loading,
  style,
  compact,
}: {
  title: string;
  onPress: () => void;
  icon?: IconName;
  variant?: BtnVariant;
  big?: boolean;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const v = BTN[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled || loading}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: v.bg, borderColor: v.border, minHeight: big ? touch.big : touch.min },
        compact && { paddingHorizontal: space.md },
        pressed && styles.pressed,
        (disabled || loading) && { opacity: 0.45 },
        style,
      ]}>
      {loading ? <ActivityIndicator color={v.fg} /> : icon ? <Icon name={icon} color={v.fg} size={big ? 30 : 24} /> : null}
      <Text style={[styles.btnText, { color: v.fg, fontSize: big ? font.title : font.label }]} numberOfLines={2}>
        {title}
      </Text>
    </Pressable>
  );
}

const BTN: Record<BtnVariant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.primary, fg: colors.onPrimary, border: colors.primaryDark },
  accent: { bg: colors.accent, fg: '#fff', border: '#8C1D17' },
  secondary: { bg: colors.surface, fg: colors.text, border: colors.text },
  danger: { bg: colors.surface, fg: colors.accent, border: colors.accent },
  ghost: { bg: 'transparent', fg: colors.primary, border: 'transparent' },
};

/** Runder Kartenknopf (schwebt über der Karte). */
export function FabButton({ icon, onPress, label, active, color }: { icon: IconName; onPress: () => void; label: string; active?: boolean; color?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.fab, active && { backgroundColor: colors.primary, borderColor: colors.primaryDark }, pressed && styles.pressed]}>
      <Icon name={icon} size={30} color={active ? '#fff' : (color ?? colors.text)} />
    </Pressable>
  );
}

/** Große Kachel für die 2-Tap-Erfassung. */
export function ActionTile({ icon, label, onPress, sub, tone = 'default' }: { icon: IconName; label: string; onPress: () => void; sub?: string; tone?: 'default' | 'primary' }) {
  const primary = tone === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.tile, primary && { backgroundColor: colors.primary, borderColor: colors.primaryDark }, pressed && styles.pressed]}>
      <Icon name={icon} size={34} color={primary ? '#fff' : colors.primary} />
      <Text style={[styles.tileText, primary && { color: '#fff' }]} numberOfLines={2}>
        {label}
      </Text>
      {sub ? (
        <Text style={[styles.tileSub, primary && { color: '#E8F0E0' }]} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </Pressable>
  );
}

// ───────────── Auswahl ─────────────

export function Chip({ label, selected, onPress, icon, color }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName; color?: string }) {
  const c = color ?? colors.primary;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={{ selected }}
      onPress={
        onPress
          ? () => {
              haptic();
              onPress();
            }
          : undefined
      }
      style={({ pressed }) => [
        styles.chip,
        selected ? { backgroundColor: c, borderColor: c } : null,
        pressed && styles.pressed,
      ]}>
      {icon ? <Icon name={icon} size={20} color={selected ? '#fff' : c} /> : null}
      <Text style={[styles.chipText, selected && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

export function ChoiceGroup<V extends string | number>({
  options,
  value,
  onChange,
  allowDeselect,
}: {
  options: { value: V; label: string; icon?: IconName; color?: string }[];
  value: V | null | undefined;
  onChange: (v: V | null) => void;
  allowDeselect?: boolean;
}) {
  return (
    <Row wrap gap={space.sm}>
      {options.map((o) => (
        <Chip
          key={String(o.value)}
          label={o.label}
          icon={o.icon}
          color={o.color}
          selected={value === o.value}
          onPress={() => onChange(allowDeselect && value === o.value ? null : o.value)}
        />
      ))}
    </Row>
  );
}

export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => {
        haptic();
        onChange(!value);
      }}
      style={({ pressed }) => [styles.toggleRow, pressed && styles.pressed]}>
      <View style={{ flex: 1 }}>
        <T>{label}</T>
        {hint ? (
          <T muted size={font.small}>
            {hint}
          </T>
        ) : null}
      </View>
      <View style={[styles.switch, value && { backgroundColor: colors.primary, borderColor: colors.primaryDark }]}>
        <View style={[styles.knob, value && { alignSelf: 'flex-end' }]} />
      </View>
    </Pressable>
  );
}

// ───────────── Eingabe ─────────────

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.xs }}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Input(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.textMuted} {...props} style={[styles.input, props.multiline && { minHeight: 110, textAlignVertical: 'top' }, props.style]} />;
}

export function NumberStepper({
  value,
  onChange,
  step = 1,
  min,
  max,
  start,
  placeholder,
  suffix,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  step?: number;
  min?: number;
  max?: number;
  /** Erster Wert beim Tippen auf +/− im leeren Feld (Standard: eine Schrittweite, z. B. 15 min). */
  start?: number;
  placeholder?: string;
  suffix?: string;
}) {
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
  const first = () => clamp(start ?? step);
  return (
    <Row gap={space.sm}>
      <Pressable accessibilityLabel="weniger" style={styles.stepBtn} onPress={() => onChange(value == null ? first() : clamp(value - step))}>
        <Icon name="minus" size={28} />
      </Pressable>
      <TextInput
        value={value == null ? '' : String(value)}
        onChangeText={(t) => {
          const n = parseFloat(t.replace(',', '.'));
          onChange(Number.isFinite(n) ? n : null);
        }}
        keyboardType="decimal-pad"
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={[styles.input, { flex: 1, flexBasis: 0, minWidth: 0, textAlign: 'center', fontSize: font.title, fontWeight: '700' }]}
      />
      {suffix ? <T bold>{suffix}</T> : null}
      <Pressable accessibilityLabel="mehr" style={styles.stepBtn} onPress={() => onChange(value == null ? first() : clamp(value + step))}>
        <Icon name="plus" size={28} />
      </Pressable>
    </Row>
  );
}

// ───────────── Sonstiges ─────────────

export function EmptyState({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={56} color={colors.textMuted} />
      <T bold size={font.title} style={{ textAlign: 'center' }}>
        {title}
      </T>
      {text ? (
        <T muted style={{ textAlign: 'center' }}>
          {text}
        </T>
      ) : null}
      {action}
    </View>
  );
}

export function Badge({ label, color, bg, icon }: { label: string; color: string; bg: string; icon?: IconName }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg, borderColor: color }]}>
      {icon ? <Icon name={icon} size={16} color={color} /> : null}
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export function KeyValue({ k, v }: { k: string; v: ReactNode }) {
  return (
    <View style={styles.kv}>
      <Text style={styles.kvKey}>{k}</Text>
      {typeof v === 'string' || typeof v === 'number' ? <Text style={styles.kvVal}>{v}</Text> : v}
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  footer: { paddingHorizontal: space.lg, paddingTop: space.md, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, gap: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border, gap: space.sm },
  pressed: { opacity: 0.7, transform: [{ scale: 0.98 }] },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm },
  sectionTitle: { fontSize: font.title, fontWeight: '800', color: colors.text },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, borderRadius: radius.md, paddingHorizontal: space.lg, borderWidth: 2 },
  btnText: { fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  fab: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.text, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 6 },
  tile: { flexBasis: '47%', flexGrow: 1, minHeight: 104, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.border, padding: space.md, alignItems: 'center', justifyContent: 'center', gap: 4 },
  tileText: { fontSize: font.label, fontWeight: '700', color: colors.text, textAlign: 'center' },
  tileSub: { fontSize: 13, color: colors.textMuted },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  chipText: { fontSize: font.label, fontWeight: '600', color: colors.text },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch.min, paddingVertical: space.sm },
  switch: { width: 64, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surfaceAlt, padding: 3, justifyContent: 'center' },
  knob: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border },
  label: { fontSize: font.label, fontWeight: '700', color: colors.text },
  hint: { fontSize: font.small, color: colors.textMuted },
  input: { minHeight: touch.min, borderWidth: 2, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: space.md, paddingVertical: space.sm, fontSize: font.body, color: colors.text },
  stepBtn: { width: touch.min, height: touch.min, borderRadius: radius.md, borderWidth: 2, borderColor: colors.text, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  empty: { alignItems: 'center', gap: space.md, padding: space.xxl },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, borderWidth: 1.5, alignSelf: 'flex-start' },
  badgeText: { fontSize: 14, fontWeight: '700' },
  kv: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md, paddingVertical: 6 },
  kvKey: { fontSize: font.body, color: colors.textMuted },
  kvVal: { fontSize: font.body, color: colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
});
