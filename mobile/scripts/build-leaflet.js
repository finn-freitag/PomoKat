// Bettet Leaflet (JS + CSS) als Strings in ein TS-Modul ein, damit die Karte
// ohne Internet (offline) in der WebView geladen werden kann.
const fs = require('fs');
const path = require('path');
const dir = path.dirname(require.resolve('leaflet/package.json'));
const js = fs.readFileSync(path.join(dir, 'dist/leaflet.js'), 'utf8');
const css = fs.readFileSync(path.join(dir, 'dist/leaflet.css'), 'utf8');
const out = `// AUTOMATISCH GENERIERT von scripts/build-leaflet.js – nicht bearbeiten.\n` +
  `export const LEAFLET_JS = ${JSON.stringify(js)};\n` +
  `export const LEAFLET_CSS = ${JSON.stringify(css)};\n`;
fs.writeFileSync(path.join(__dirname, '../src/map/leafletAssets.ts'), out);
console.log('leafletAssets.ts geschrieben (' + Math.round(out.length / 1024) + ' KB)');
