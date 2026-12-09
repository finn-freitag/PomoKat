import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Minimaler Änderungs-Bus: Jede Schreiboperation ruft `notifyChange()`,
 * alle `useData`-Hooks laden daraufhin neu. Genügt für eine lokale SQLite-App
 * und hält die Abhängigkeiten klein.
 */
let version = 0;
const listeners = new Set<() => void>();

export function notifyChange() {
  version++;
  listeners.forEach((l) => l());
}

/** Für Hintergrunddienste (z. B. entprellter Sync nach Änderungen). */
export function subscribeChanges(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useDataVersion() {
  const [v, setV] = useState(version);
  useEffect(() => {
    const l = () => setV(version);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return v;
}

/** Lädt asynchrone Daten und aktualisiert bei jeder Datenänderung. */
export function useData<T>(loader: () => Promise<T>, deps: unknown[] = []): { data: T | undefined; loading: boolean; reload: () => void } {
  const v = useDataVersion();
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });

  useEffect(() => {
    let alive = true;
    loaderRef
      .current()
      .then((d) => alive && setData(d))
      .catch((e) => console.warn('useData', e))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, tick, ...deps]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, reload };
}
