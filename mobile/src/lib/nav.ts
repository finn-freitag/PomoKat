import { router } from 'expo-router';

export type MapLink = {
  focusTree?: string;
  focusMeadow?: string;
  focusBounds?: string;
  showOffline?: '1';
  editMeadow?: string;
  placeTree?: string;
  draw?: '1';
  onboarding?: '1';
};

/**
 * Springt zur (einzigen) Karteninstanz zurück, statt eine neue auf den Stack
 * zu legen. Der Zeitstempel `t` sorgt dafür, dass derselbe Link erneut wirkt.
 */
/** Zurück – oder zum Fallback, wenn es keinen Verlauf gibt (z. B. Deep-Link). */
export function goBack(fallback: '/' | '/trees' | '/meadows' = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

export function goToMap(link: MapLink) {
  router.dismissTo({ pathname: '/', params: { ...link, t: String(Date.now()) } });
}
