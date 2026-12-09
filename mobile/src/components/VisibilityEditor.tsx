import { View } from 'react-native';

import { LISTED_LABEL, POSITION_OPTIONS, VISIBILITY_FLAGS, VISIBILITY_LABELS } from '@/domain/constants';
import type { PositionVisibility, PublicVisibility, VisibilityOverride } from '@/domain/types';
import { resolveVisibility } from '@pomokat/shared';
import { font, space } from '@/theme';
import { ChoiceGroup, T, Toggle } from './ui';

/**
 * Sichtbarkeit für Konto, Fläche oder Baum (gleiche Logik wie im Web).
 * `inheritLabel` = null blendet den Erben-Schalter aus (Konto-Ebene).
 */
export function VisibilityEditor({
  value,
  parent,
  onChange,
  inheritLabel,
}: {
  value: VisibilityOverride;
  parent: PublicVisibility;
  onChange: (v: VisibilityOverride) => void;
  inheritLabel: string | null;
}) {
  const inherit = inheritLabel != null && value == null;
  const eff = resolveVisibility(parent, value);
  const set = (patch: Partial<PublicVisibility>) => {
    if (!inherit) onChange({ ...eff, ...patch });
  };
  return (
    <View style={{ gap: space.sm }}>
      {inheritLabel != null ? <Toggle label={inheritLabel} value={inherit} onChange={(v) => onChange(v ? null : { ...eff })} /> : null}
      <Toggle label={LISTED_LABEL} value={eff.listed} onChange={(v) => set({ listed: v })} hint={inherit ? 'geerbt' : 'Hauptschalter – ohne ihn ist nichts öffentlich.'} />
      <View style={{ gap: space.sm, opacity: eff.listed ? 1 : 0.55 }}>
        <T bold>Position öffentlich</T>
        <ChoiceGroup options={POSITION_OPTIONS.map((o) => ({ value: o.value, label: o.label }))} value={eff.position} onChange={(v) => v && set({ position: v as PositionVisibility })} />
        <T muted size={font.small}>
          {POSITION_OPTIONS.find((o) => o.value === eff.position)?.hint}. „Ungefähr“ schützt vor Vandalismus und Erntediebstahl.
        </T>
        {VISIBILITY_FLAGS.map((k) => (
          <Toggle key={k} label={VISIBILITY_LABELS[k]} value={eff[k]} onChange={(v) => set({ [k]: v })} hint={inherit ? 'geerbt' : undefined} />
        ))}
      </View>
      <T muted size={font.small}>
        Pflegenotizen, Eigentümer-/Adressangaben und Anmeldedaten sind nie öffentlich.
      </T>
    </View>
  );
}
