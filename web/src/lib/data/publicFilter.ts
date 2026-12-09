import {
  polygonArea,
  publicMeadowShape,
  publicTreePosition,
  resolveSelfPick,
  resolveVisibility,
  stemFormLabel,
  type DeterminationStatus,
  type LatLng,
  type PublicVisibility,
  type StemForm,
  type VisibilityOverride,
} from '@pomokat/shared';

/**
 * Reine Filterfunktionen für öffentliche Darstellungen (ohne DB, gut testbar).
 * Grundsatz: Was nicht ausdrücklich freigegeben ist, erscheint nicht.
 * Pflegenotizen, owner_info/Adressen und Login-Daten werden nie ausgegeben.
 */

export type RawTree = {
  id: string;
  short_id: string;
  label: string | null;
  meadow_id: string | null;
  lat: number | null;
  lng: number | null;
  planting_year: number | null;
  stem_form: StemForm | null;
  sponsorship: string | null;
  visibility: VisibilityOverride;
  self_pick: number | null;
  cover_photo_id?: string | null;
  notes?: string | null;
};

export type RawMeadow = {
  id: string;
  name: string;
  polygon: LatLng[];
  visibility: VisibilityOverride;
  self_pick: number;
  short_id?: string | null;
  public_info?: string | null;
  owner_info?: string | null;
  notes?: string | null;
};

export type RawGraft = {
  tree_id: string;
  status: DeterminationStatus;
  working_name: string | null;
  is_main: number;
  variety_name: string | null;
  taste: string | null;
  usage: string | null;
  ripening_month: number | null;
  eating_ripeness: string | null;
};

export type PublicGraft = {
  name: string;
  status: DeterminationStatus;
  is_main: boolean;
  taste?: string | null;
  usage?: string | null;
  ripening_month?: number | null;
  eating_ripeness?: string | null;
};

export type PublicTree = {
  id: string;
  short_id: string;
  label: string | null;
  meadow_id: string | null;
  meadow_name: string | null;
  position: (LatLng & { approx: boolean }) | null;
  grafts: PublicGraft[] | null;
  planting_year: number | null;
  stem_form: string | null;
  sponsorship: string | null;
  self_pick: boolean | null;
  photos: boolean;
  yields: boolean;
  /** Profilbild (öffentlich, sobald der Baum öffentlich ist) */
  cover_photo_id: string | null;
  vis: PublicVisibility;
};

export type PublicMeadow = {
  id: string;
  name: string;
  short_id: string | null;
  /** öffentlicher Infotext (nicht die privaten Notizen) */
  public_info: string | null;
  polygon: LatLng[] | null;
  center: LatLng | null;
  area: number | null;
  self_pick: boolean | null;
  vis: PublicVisibility;
};

export function meadowVisibility(account: VisibilityOverride, m: RawMeadow | null | undefined) {
  return resolveVisibility(account, m?.visibility ?? null);
}

export function treeVisibility(account: VisibilityOverride, m: RawMeadow | null | undefined, t: RawTree) {
  return resolveVisibility(account, m?.visibility ?? null, t.visibility);
}

/**
 * Öffentliche Sicht auf einen Baum. `full` = Betrachter hat Zugriff (Eigentum/Freigabe):
 * dann exakte Daten (aber trotzdem keine Notizen/Adressen in dieser Ansicht).
 * Gibt null zurück, wenn der Baum nicht öffentlich ist.
 */
export function filterTree(t: RawTree, meadow: RawMeadow | null, account: VisibilityOverride, grafts: RawGraft[], full = false): PublicTree | null {
  const vis = full ? { ...resolveVisibility({ listed: true, position: 'exact', variety: true, taste: true, ripening: true, sponsorship: true, plantingYear: true, photos: true, yields: true, selfPick: true }) } : treeVisibility(account, meadow, t);
  if (!vis.listed) return null;
  const pick = resolveSelfPick(meadow?.self_pick, t.self_pick);
  return {
    id: t.id,
    short_id: t.short_id,
    label: t.label,
    meadow_id: meadow ? meadow.id : null,
    meadow_name: meadow && (full || meadowVisibility(account, meadow).listed) ? meadow.name : null,
    position: publicTreePosition(vis.position, t, meadow?.polygon),
    grafts: vis.variety
      ? grafts
          .filter((g) => g.tree_id === t.id)
          .sort((a, b) => b.is_main - a.is_main)
          .map((g) => ({
            name: g.variety_name ?? g.working_name ?? 'Unbestimmte Sorte',
            status: g.status,
            is_main: g.is_main === 1,
            ...(vis.taste ? { taste: g.taste, usage: g.usage } : {}),
            ...(vis.ripening ? { ripening_month: g.ripening_month, eating_ripeness: g.eating_ripeness } : {}),
          }))
      : null,
    planting_year: vis.plantingYear ? t.planting_year : null,
    stem_form: vis.plantingYear && t.stem_form ? stemFormLabel(t.stem_form) : null,
    sponsorship: vis.sponsorship ? t.sponsorship : null,
    self_pick: vis.selfPick ? pick : null,
    photos: vis.photos,
    yields: vis.yields,
    cover_photo_id: t.cover_photo_id ?? null,
    vis,
  };
}

export function filterMeadow(m: RawMeadow, account: VisibilityOverride, full = false): PublicMeadow | null {
  const vis = full ? resolveVisibility({ listed: true, position: 'exact', selfPick: true }) : meadowVisibility(account, m);
  if (!vis.listed) return null;
  const shape = publicMeadowShape(vis.position, m.polygon);
  return {
    id: m.id,
    name: m.name,
    short_id: m.short_id ?? null,
    public_info: m.public_info?.trim() || null,
    polygon: shape.polygon,
    center: shape.center,
    area: vis.position === 'hidden' || m.polygon.length < 3 ? null : polygonArea(m.polygon),
    self_pick: vis.selfPick ? m.self_pick === 1 : null,
    vis,
  };
}
