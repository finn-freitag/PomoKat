'use client';

import { DEFAULT_TILE_SOURCE } from '@pomokat/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Icon } from './Icon';
import type { MapMarker, MapMeadow, MapTree } from './map/LeafletMap';
import { Map } from './map/Map';

const CONSENT_KEY = 'pomokat.public-map-consent-osm';

/**
 * Karte für öffentliche Seiten (nur freigegebene Positionen) mit 2-Klick-Datenschutzlösung:
 * Externe Kartenkacheln (OpenStreetMap) werden erst nach ausdrücklicher
 * Einwilligung geladen, damit beim Seitenaufruf keine IP-Adresse an Dritte übertragen wird.
 */
export function PublicMap({ trees, meadows, markers, className }: { trees: MapTree[]; meadows: MapMeadow[]; markers?: MapMarker[]; className?: string }) {
  const [allowed, setAllowed] = useState(false);
  const [remember, setRemember] = useState(false);
  const [savedInSession, setSavedInSession] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(CONSENT_KEY) === '1') {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setAllowed(true);
        setSavedInSession(true);
      }
    } catch {
      /* ohne sessionStorage: pro Ansicht fragen */
    }
  }, []);

  function accept() {
    if (remember) {
      try {
        sessionStorage.setItem(CONSENT_KEY, '1');
        setSavedInSession(true);
      } catch {
        /* egal */
      }
    }
    setAllowed(true);
  }

  function revoke() {
    try {
      sessionStorage.removeItem(CONSENT_KEY);
    } catch {
      /* egal */
    }
    setSavedInSession(false);
    setRemember(false);
    setAllowed(false);
  }

  if (!allowed) {
    return (
      <div className={`map map-consent ${className ?? ''}`} role="region" aria-label="Datenschutzhinweis für externe Karte">
        <div className="map-consent-inner">
          <Icon name="map-outline" size={36} color="var(--primary)" />
          <h3>Karte laden</h3>
          <p className="small muted">
            Um diese Karte anzuzeigen, werden Kartenbilder von <strong>OpenStreetMap</strong> (OpenStreetMap Foundation, Großbritannien) direkt in deinem Browser geladen. Dabei werden deine
            IP-Adresse und die Domain dieser Website dorthin übermittelt. Details findest du in der <Link href="/datenschutz">Datenschutzerklärung</Link>.
          </p>
          <label className="check map-consent-check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            <span className="small">Auswahl für diese Browser-Sitzung merken</span>
          </label>
          <button type="button" className="btn" onClick={accept}>
            <Icon name="map-outline" size={20} /> Karte laden
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 6 }}>
      <Map tileSource={DEFAULT_TILE_SOURCE} meadows={meadows} trees={trees} markers={markers} className={className} fitKey="public" />
      {savedInSession ? (
        <div className="row-between tiny muted">
          <span>Karte von OpenStreetMap aktiv (für diese Sitzung gemerkt).</span>
          <button type="button" className="btn ghost compact" onClick={revoke} style={{ minHeight: 32, fontSize: 13 }}>
            Einwilligung widerrufen
          </button>
        </div>
      ) : null}
    </div>
  );
}
