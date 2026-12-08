import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

export type Fix = { lat: number; lng: number; accuracy: number };

export async function ensureLocationPermission(): Promise<boolean> {
  const cur = await Location.getForegroundPermissionsAsync();
  if (cur.granted) return true;
  const req = await Location.requestForegroundPermissionsAsync();
  return req.granted;
}

/** Live-Position für die Karte (nur solange `enabled`). */
export function useLivePosition(enabled: boolean): Fix | null {
  const [fix, setFix] = useState<Fix | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    (async () => {
      if (!(await ensureLocationPermission()) || cancelled) return;
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 1, timeInterval: 2000 }, (l) =>
        setFix({ lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy ?? 50 }),
      );
      if (cancelled) sub.remove();
    })().catch(() => {});
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [enabled]);
  return enabled ? fix : null;
}

/**
 * GPS-Mittelung: Unter Baumkronen streut GPS um 3–5 m. Mehrere Messungen über
 * einige Sekunden, gewichtet nach Genauigkeit, liefern einen stabileren Punkt.
 */
export async function averagedFix(durationMs: number, onUpdate: (f: Fix, samples: number) => void, isCancelled: () => boolean): Promise<Fix | null> {
  if (!(await ensureLocationPermission())) return null;
  const samples: Fix[] = [];
  return new Promise((resolve) => {
    let sub: Location.LocationSubscription | null = null;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      sub?.remove();
      if (!samples.length) return resolve(null);
      let wSum = 0, lat = 0, lng = 0;
      for (const s of samples) {
        const w = 1 / Math.max(1, s.accuracy) ** 2;
        wSum += w;
        lat += s.lat * w;
        lng += s.lng * w;
      }
      const best = Math.min(...samples.map((s) => s.accuracy));
      // Gemittelte Genauigkeit ist besser als die beste Einzelmessung, aber konservativ geschätzt
      resolve({ lat: lat / wSum, lng: lng / wSum, accuracy: Math.max(1, best / Math.sqrt(Math.min(samples.length, 4))) });
    };
    Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 500, distanceInterval: 0 }, (l) => {
      const f = { lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy ?? 50 };
      samples.push(f);
      onUpdate(f, samples.length);
      if (isCancelled()) finish();
    })
      .then((s) => {
        if (done) s.remove();
        else sub = s;
      })
      .catch(() => resolve(null));
    setTimeout(finish, durationMs);
  });
}
