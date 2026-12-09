import { Icon } from './Icon';

export const EXPORT_FORMATS = [
  { href: '/api/v1/export/csv', label: 'CSV – je Baum', hint: 'Tabellenkalkulation' },
  { href: '/api/v1/export/grafts', label: 'CSV – je Sorte am Baum', hint: 'Sortenkartierung, Erhalternetzwerke' },
  { href: '/api/v1/export/geojson', label: 'GeoJSON', hint: 'QGIS, Behörden' },
  { href: '/api/v1/export/kml', label: 'KML', hint: 'Google Earth, kommunale GIS' },
  { href: '/api/v1/export/gpx', label: 'GPX', hint: 'GPS-Geräte, OsmAnd' },
];

/** Export-Auswahl (eigene und freigegebene Bäume, inkl. genauer Positionen). */
export function ExportLinks({ compact }: { compact?: boolean }) {
  return (
    <details className="export-menu">
      <summary className={`btn secondary ${compact ? 'compact' : ''}`}>
        <Icon name="download" size={20} /> Export
      </summary>
      <ul>
        {EXPORT_FORMATS.map((f) => (
          <li key={f.href}>
            <a href={f.href} download>
              <b>{f.label}</b>
              <span className="hint">{f.hint}</span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
