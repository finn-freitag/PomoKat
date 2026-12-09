import type { BloomTime, Species } from './types';

/**
 * Mitgelieferte Grundliste: verbreitete Streuobst- und Regionalsorten von
 * Apfel (dazu einige Haus- und Plantagensorten wie Elstar, Idared, Jonagold,
 * die in Gärten vorkommen, im Streuobst aber selten sind), Birne, Kirsche,
 * Zwetschge/Pflaume, Mirabelle/Reneklode, Quitte und Walnuss. Speierling und
 * Elsbeere stehen meist als Sämlinge und haben keine Sortenliste.
 * Pflückreife als Hauptmonat in mittleren Lagen (für Filter wie „Pflückreife im
 * Oktober“); je nach Lage und Jahr ± 2–3 Wochen.
 *
 * Die IDs sind fest vergeben und auf allen Geräten und Servern gleich. Nur so
 * zeigen synchronisierte Sorten-Zuordnungen (grafts.variety_id) überall auf
 * dieselbe Sorte. Neue Sorten bekommen immer eine neue, fortlaufende ID;
 * vorhandene IDs werden nie geändert oder wiederverwendet.
 *
 * App und Cloud gleichen die Liste bei jedem Start ab (neue Sorten einfügen,
 * mitgelieferte Einträge aktualisieren, eigene Sorten nie anfassen).
 */
export type SeedVariety = {
  id: string;
  name: string;
  synonyms?: string;
  ripening: number;
  eating: string;
  taste: string;
  usage: string;
  /** Obstart (fehlt = Apfel) */
  species?: Species;
  /** Hinweise, z. B. Sammelname, Inhaltsstoffe, Reife in Kirschwochen */
  notes?: string;
  /** Blütezeit (nur wo belegt, siehe POLLINATION_DATA) */
  bloom?: BloomTime;
  /** 2 = diploid, 3 = triploid (nur wo belegt) */
  ploidy?: 2 | 3;
};

export const BUILTIN_VARIETY_PREFIX = '00000000-0000-4000-a000-';

export const isBuiltinVarietyId = (id: string | null | undefined) => !!id && id.startsWith(BUILTIN_VARIETY_PREFIX);

/** Feste ID der mitgelieferten Sorte Nr. n (1, 2, 3 …). */
export const builtinVarietyId = (n: number) => `${BUILTIN_VARIETY_PREFIX}${String(n).padStart(12, '0')}`;

const BASE_SEED: SeedVariety[] = [
  { id: '00000000-0000-4000-a000-000000000001', name: 'Weißer Klarapfel', synonyms: 'Klarapfel, Augustapfel, Haferapfel, Durchsichtiger Sommerapfel, Yellow Transparent', ripening: 7, eating: 'Jul–Aug', taste: 'säuerlich, erfrischend, wird schnell mehlig', usage: 'Tafel, Mus' },
  { id: '00000000-0000-4000-a000-000000000002', name: 'James Grieve', ripening: 8, eating: 'Aug–Okt', taste: 'saftig, süßsäuerlich, aromatisch', usage: 'Tafel, Küche, Saft' },
  { id: '00000000-0000-4000-a000-000000000003', name: 'Gravensteiner', ripening: 8, eating: 'Sep–Nov', taste: 'würzig-aromatisch, süßsäuerlich', usage: 'Tafel, Küche, Saft' },
  { id: '00000000-0000-4000-a000-000000000004', name: 'Dülmener Rosenapfel', synonyms: 'Dülmener Herbstrosenapfel, Dülmener Rose', ripening: 9, eating: 'Sep–Dez', taste: 'süßsäuerlich, fein würzig, saftig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000005', name: 'Geheimrat Dr. Oldenburg', synonyms: 'Geheimrat Oldenburg, Oldenburg', ripening: 9, eating: 'Sep–Nov', taste: 'saftig, süßsäuerlich', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000006', name: 'Danziger Kantapfel', synonyms: 'Roter Kantapfel, Kantapfel', ripening: 9, eating: 'Okt–Dez', taste: 'weinsäuerlich, saftig', usage: 'Tafel, Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000007', name: 'Kardinal Bea', ripening: 9, eating: 'Okt–Dez', taste: 'süßsäuerlich, leicht würzig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000008', name: 'Cox Orange', synonyms: "Cox Orangenrenette, Cox' Orangen-Renette, Cox's Orange Pippin", ripening: 9, eating: 'Okt–Jan', taste: 'sehr aromatisch, süßsäuerlich', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000009', name: 'Elstar', ripening: 9, eating: 'Okt–Jan', taste: 'süßsäuerlich, aromatisch', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000010', name: 'Goldparmäne', synonyms: 'Wintergoldparmäne, Reine des Reinettes', ripening: 9, eating: 'Okt–Jan', taste: 'nussig, würzig, süß', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000011', name: 'Jakob Lebel', ripening: 9, eating: 'Okt–Dez', taste: 'säuerlich, erfrischend, leicht würzig', usage: 'Küche, Tafel, Most' },
  { id: '00000000-0000-4000-a000-000000000012', name: 'Landsberger Renette', ripening: 9, eating: 'Okt–Jan', taste: 'saftig, mild süßsäuerlich', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000013', name: 'Prinz Albrecht von Preußen', synonyms: 'Prinz Albrecht', ripening: 9, eating: 'Okt–Jan', taste: 'mild, süßsäuerlich', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000014', name: 'Rote Sternrenette', synonyms: 'Sternrenette, Herbststernrenette, Weihnachtsapfel', ripening: 10, eating: 'Nov–Jan', taste: 'süßsäuerlich, leicht würzig', usage: 'Tafel, Dekoration' },
  { id: '00000000-0000-4000-a000-000000000015', name: 'Schafsnase', synonyms: 'Rheinische Schafsnase', ripening: 9, eating: 'Okt–Jan', taste: 'mild süß, wenig Säure', usage: 'Tafel, Küche, Dörrobst', notes: 'Sammelname für mehrere Sorten (z. B. Rheinische, Gelbe Schafsnase) – bei der Kartierung möglichst präzisieren.' },
  { id: '00000000-0000-4000-a000-000000000016', name: 'Schöner aus Boskoop', synonyms: 'Boskoop, Boskop, Belle de Boskoop', ripening: 10, eating: 'Dez–Apr', taste: 'kräftig säuerlich, aromatisch', usage: 'Tafel, Backen, Saft' },
  { id: '00000000-0000-4000-a000-000000000017', name: 'Kaiser Wilhelm', ripening: 10, eating: 'Nov–Mär', taste: 'süßsäuerlich, nussig, leicht himbeerartig', usage: 'Tafel, Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000018', name: 'Rheinischer Winterrambur', synonyms: 'Winterrambur', ripening: 10, eating: 'Dez–Mär', taste: 'säuerlich, kräftig', usage: 'Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000019', name: 'Rheinischer Bohnapfel', synonyms: 'Bohnapfel', ripening: 10, eating: 'Feb–Jun', taste: 'säuerlich, herb', usage: 'Most, Küche' },
  // Reift Ende Oktober bis Mitte November (raue Lagen später), bis März lagerfähig
  { id: '00000000-0000-4000-a000-000000000020', name: 'Bittenfelder Sämling', synonyms: 'Bittenfelder', ripening: 10, eating: 'Nov–Mär', taste: 'kräftig säuerlich, zuckerreich, fest', usage: 'Most, Saft, Unterlage' },
  { id: '00000000-0000-4000-a000-000000000021', name: 'Brettacher', synonyms: 'Brettacher Sämling', ripening: 10, eating: 'Jan–Mai', taste: 'säuerlich, erfrischend', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000022', name: 'Freiherr von Berlepsch', synonyms: 'Berlepsch, Goldrenette Freiherr von Berlepsch', ripening: 10, eating: 'Dez–Mär', taste: 'würzig, kräftig säuerlich, aromatisch', usage: 'Tafel, Saft', notes: 'Sehr hoher Vitamin-C-Gehalt.' },
  { id: '00000000-0000-4000-a000-000000000023', name: 'Finkenwerder Herbstprinz', synonyms: 'Finkenwerder Prinz', ripening: 10, eating: 'Nov–Feb', taste: 'süßsäuerlich, aromatisch', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000024', name: 'Hauxapfel', ripening: 10, eating: 'Jan–Apr', taste: 'säuerlich', usage: 'Most, Küche' },
  { id: '00000000-0000-4000-a000-000000000025', name: 'Idared', ripening: 10, eating: 'Dez–Apr', taste: 'mild säuerlich', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000026', name: 'Jonagold', ripening: 10, eating: 'Nov–Mär', taste: 'süß, aromatisch', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000027', name: 'Roter Eiserapfel', synonyms: 'Eiserapfel, Paradiesapfel', ripening: 10, eating: 'Jan–Jun', taste: 'säuerlich, wenig Aroma', usage: 'Most, Saft, Küche' },
  { id: '00000000-0000-4000-a000-000000000028', name: 'Topaz', ripening: 10, eating: 'Nov–Mär', taste: 'süßsäuerlich, kräftig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000029', name: 'Winterglockenapfel', synonyms: 'Glockenapfel', ripening: 10, eating: 'Jan–Mai', taste: 'säuerlich, erfrischend', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000030', name: 'Zabergäu Renette', synonyms: 'Zabergäurenette', ripening: 10, eating: 'Nov–Mär', taste: 'würzig, säuerlich', usage: 'Tafel, Küche, Saft' },
  { id: '00000000-0000-4000-a000-000000000031', name: 'Ontario', ripening: 10, eating: 'Jan–Mai', taste: 'saftig, säuerlich', usage: 'Tafel, Küche' },
  // Knospenmutante von Schöner aus Boskoop (Schmitz-Hübsch, 1923), eigene Pflanzgut-Linie
  { id: '00000000-0000-4000-a000-000000000032', name: 'Roter Boskoop', synonyms: 'Schmitz-Hübsch', ripening: 10, eating: 'Dez–Apr', taste: 'kräftig säuerlich, aromatisch', usage: 'Tafel, Backen, Saft' },
  // ── Sommeräpfel ──────────────────────────────────────────────────────────
  { id: '00000000-0000-4000-a000-000000000033', name: 'Roter Astrachan', synonyms: 'Astrachan', ripening: 7, eating: 'Jul–Aug', taste: 'säuerlich, saftig, wird schnell mehlig', usage: 'Tafel, Mus' },
  { id: '00000000-0000-4000-a000-000000000034', name: 'Pfirsichroter Sommerapfel', synonyms: 'Roter Sommerapfel', ripening: 8, eating: 'Aug–Sep', taste: 'süßsäuerlich, mild, bald mehlig', usage: 'Tafel, Mus' },
  { id: '00000000-0000-4000-a000-000000000035', name: 'Charlamowsky', synonyms: 'Borowitzky, Borovinka', ripening: 8, eating: 'Aug–Sep', taste: 'säuerlich, erfrischend', usage: 'Tafel, Küche, Saft' },
  { id: '00000000-0000-4000-a000-000000000036', name: 'Discovery', ripening: 8, eating: 'Aug–Sep', taste: 'süßsäuerlich, leicht erdbeerartig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000037', name: 'Gelber Richard', ripening: 9, eating: 'Sep–Okt', taste: 'mild süßsäuerlich, saftig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000038', name: 'Croncels', synonyms: 'Transparent von Croncels', ripening: 9, eating: 'Sep–Okt', taste: 'mild süßsäuerlich, saftig, druckempfindlich', usage: 'Tafel, Küche, Saft' },
  { id: '00000000-0000-4000-a000-000000000039', name: 'Jakob Fischer', synonyms: 'Schöner vom Oberland', ripening: 9, eating: 'Sep–Okt', taste: 'säuerlich-süß, saftig, mild', usage: 'Tafel, Küche, Most' },
  // ── Herbstäpfel ──────────────────────────────────────────────────────────
  { id: '00000000-0000-4000-a000-000000000040', name: 'Alkmene', synonyms: 'Early Windsor', ripening: 9, eating: 'Sep–Okt', taste: 'aromatisch, süßsäuerlich, coxähnlich', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000041', name: 'Ernst Bosch', ripening: 9, eating: 'Sep–Nov', taste: 'süß, mild, wenig Säure', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000042', name: 'Ellisons Orange', synonyms: "Ellison's Orange", ripening: 9, eating: 'Sep–Nov', taste: 'süßsäuerlich, anisartig würzig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000043', name: 'Kaiser Alexander', synonyms: 'Grand Alexandre, Aporta', ripening: 9, eating: 'Sep–Nov', taste: 'mild süßsäuerlich, locker, wenig Aroma', usage: 'Küche, Tafel, Schauapfel' },
  { id: '00000000-0000-4000-a000-000000000044', name: 'Geflammter Kardinal', synonyms: 'Kardinal', ripening: 9, eating: 'Sep–Nov', taste: 'süßsäuerlich, mild würzig', usage: 'Tafel, Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000045', name: 'Schöner aus Herrnhut', ripening: 9, eating: 'Sep–Nov', taste: 'süßsäuerlich, mild, saftig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000046', name: 'Prinzenapfel', synonyms: 'Hasenkopf, Ananasapfel', ripening: 9, eating: 'Okt–Dez', taste: 'mild süßsäuerlich, schwach würzig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000047', name: 'Roter Herbstkalvill', synonyms: 'Roter Herbst-Calvill', ripening: 9, eating: 'Okt–Dez', taste: 'süßsäuerlich, leicht zimt-/himbeerartig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000048', name: 'Signe Tillisch', ripening: 9, eating: 'Okt–Dez', taste: 'süßsäuerlich, aromatisch, saftig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000049', name: 'Biesterfelder Renette', ripening: 9, eating: 'Okt–Dez', taste: 'süßsäuerlich, fein würzig, saftig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000050', name: 'Oberländer Himbeerapfel', ripening: 9, eating: 'Okt–Dez', taste: 'süßsäuerlich, leicht himbeerartig', usage: 'Tafel, Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000051', name: 'Grahams Jubiläumsapfel', synonyms: 'Grahams Jubiläum, Grahams Königin-Jubiläumsapfel', ripening: 9, eating: 'Okt–Dez', taste: 'frisch säuerlich, fein', usage: 'Küche, Most, Tafel' },
  { id: '00000000-0000-4000-a000-000000000052', name: 'Gelber Edelapfel', synonyms: 'Golden Noble', ripening: 9, eating: 'Okt–Dez', taste: 'säuerlich, fein, saftig', usage: 'Küche, Tafel' },
  { id: '00000000-0000-4000-a000-000000000053', name: 'Maunzenapfel', synonyms: 'Maunzen', ripening: 9, eating: 'Okt–Feb', taste: 'stark säuerlich, fest, baumreif leicht bitter', usage: 'Most, Küche' },
  { id: '00000000-0000-4000-a000-000000000054', name: 'Hibernal', ripening: 9, eating: 'Okt–Jan', taste: 'säuerlich, herb', usage: 'Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000055', name: 'Holsteiner Cox', ripening: 9, eating: 'Okt–Jan', taste: 'aromatisch, süßsäuerlich, würzig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000056', name: 'Ingrid Marie', ripening: 9, eating: 'Okt–Jan', taste: 'süßsäuerlich, aromatisch', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000057', name: 'Santana', ripening: 9, eating: 'Okt–Jan', taste: 'süßsäuerlich, saftig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000058', name: 'Reanda', ripening: 9, eating: 'Okt–Jan', taste: 'säuerlich, kräftig', usage: 'Tafel, Saft' },
  { id: '00000000-0000-4000-a000-000000000059', name: 'Remo', ripening: 9, eating: 'Okt–Dez', taste: 'stark säuerlich', usage: 'Saft, Most, Küche' },
  { id: '00000000-0000-4000-a000-000000000060', name: 'Graue Herbstrenette', ripening: 9, eating: 'Okt–Dez', taste: 'süßsäuerlich, würzig, nussig', usage: 'Tafel, Küche, Most' },
  // ── Winteräpfel (Tafel/Wirtschaft) ───────────────────────────────────────
  { id: '00000000-0000-4000-a000-000000000061', name: 'Gelber Bellefleur', synonyms: 'Bellefleur', ripening: 10, eating: 'Nov–Feb', taste: 'süßsäuerlich, fein würzig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000062', name: 'Roter Bellefleur', synonyms: 'Siebenschläfer', ripening: 10, eating: 'Nov–Feb', taste: 'süßsäuerlich, saftig, mild würzig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000063', name: 'Ananasrenette', ripening: 10, eating: 'Nov–Feb', taste: 'süßsäuerlich, ananasartig würzig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000064', name: 'Goldrenette von Blenheim', synonyms: 'Blenheim, Blenheim Orange', ripening: 10, eating: 'Nov–Feb', taste: 'nussig, süßsäuerlich, würzig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000065', name: 'Harberts Renette', synonyms: "Harbert's Renette", ripening: 10, eating: 'Nov–Feb', taste: 'süßsäuerlich, würzig', usage: 'Tafel, Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000066', name: 'Coulons Renette', ripening: 10, eating: 'Nov–Jan', taste: 'süßsäuerlich, würzig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000067', name: 'Luiken', synonyms: 'Luikenapfel', ripening: 10, eating: 'Nov–Feb', taste: 'süßsäuerlich, saftig', usage: 'Most, Küche' },
  { id: '00000000-0000-4000-a000-000000000068', name: 'Gewürzluiken', synonyms: 'Gewürzluikenapfel', ripening: 10, eating: 'Nov–Mär', taste: 'säuerlich, leicht würzig, saftig', usage: 'Tafel, Most' },
  { id: '00000000-0000-4000-a000-000000000069', name: 'Spartan', ripening: 10, eating: 'Nov–Feb', taste: 'süß, mild aromatisch', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000070', name: 'Florina', ripening: 10, eating: 'Nov–Mär', taste: 'süß, mild aromatisch', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000071', name: 'Zuccalmaglios Renette', ripening: 10, eating: 'Nov–Mär', taste: 'süßsäuerlich, würzig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000072', name: 'Westfälische Tiefblüte', ripening: 10, eating: 'Nov–Mär', taste: 'süßsäuerlich, schwach würzig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000073', name: 'Bismarckapfel', synonyms: 'Fürst Bismarck', ripening: 10, eating: 'Nov–Feb', taste: 'säuerlich, wenig Aroma', usage: 'Küche' },
  { id: '00000000-0000-4000-a000-000000000074', name: 'Kanadarenette', synonyms: 'Weiße Wachsrenette, Reinette du Canada', ripening: 10, eating: 'Dez–Mär', taste: 'süßsäuerlich, würzig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000075', name: 'Edelborsdorfer', synonyms: 'Borsdorfer, Edler Winterborsdorfer', ripening: 10, eating: 'Dez–Mär', taste: 'süß, würzig-aromatisch, fest', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000076', name: 'Muskatrenette', ripening: 10, eating: 'Dez–Mär', taste: 'süßsäuerlich, muskatwürzig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000077', name: 'Minister von Hammerstein', ripening: 10, eating: 'Dez–Mär', taste: 'süßsäuerlich, würzig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000078', name: 'Schweizer Orangenapfel', ripening: 10, eating: 'Dez–Mär', taste: 'süßsäuerlich, aromatisch', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000079', name: 'Engelsberger Renette', ripening: 10, eating: 'Dez–Mär', taste: 'süßsäuerlich, leicht würzig', usage: 'Tafel, Most' },
  { id: '00000000-0000-4000-a000-000000000080', name: 'Weißer Wintertaffetapfel', synonyms: 'Wachsapfel', ripening: 10, eating: 'Dez–Mär', taste: 'süßsäuerlich, mild', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000081', name: 'Rewena', ripening: 10, eating: 'Dez–Mär', taste: 'süßsäuerlich, kräftig', usage: 'Tafel, Saft' },
  { id: '00000000-0000-4000-a000-000000000082', name: 'Winterzitronenapfel', synonyms: 'Zitronenapfel', ripening: 10, eating: 'Dez–Mär', taste: 'säuerlich, erfrischend', usage: 'Küche, Tafel' },
  { id: '00000000-0000-4000-a000-000000000083', name: 'Baumanns Renette', synonyms: "Baumann's Renette", ripening: 10, eating: 'Dez–Apr', taste: 'süßsäuerlich, wenig Aroma', usage: 'Tafel, Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000084', name: 'Kasseler Renette', synonyms: 'Große Kasseler Renette', ripening: 10, eating: 'Dez–Apr', taste: 'süßsäuerlich, würzig', usage: 'Tafel, Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000085', name: 'Weidners Goldrenette', ripening: 10, eating: 'Dez–Apr', taste: 'süßsäuerlich, aromatisch', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000086', name: 'Schmidtberger Renette', ripening: 10, eating: 'Dez–Apr', taste: 'süßsäuerlich, würzig', usage: 'Tafel, Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000087', name: 'Krügers Dickstiel', ripening: 10, eating: 'Dez–Apr', taste: 'säuerlich-süß, saftig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000088', name: 'Purpurroter Cousinot', ripening: 10, eating: 'Dez–Apr', taste: 'süßsäuerlich, wenig Aroma', usage: 'Tafel, Dekoration' },
  { id: '00000000-0000-4000-a000-000000000089', name: 'Rheinischer Krummstiel', ripening: 10, eating: 'Dez–Apr', taste: 'säuerlich-süß, später mild', usage: 'Tafel, Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000090', name: 'Wettringer Taubenapfel', ripening: 10, eating: 'Dez–Apr', taste: 'süßsäuerlich, leicht würzig', usage: 'Tafel, Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000091', name: 'Seestermüher Zitronenapfel', ripening: 10, eating: 'Dez–Apr', taste: 'säuerlich-frisch, zitronig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000092', name: 'Horneburger Pfannkuchen', ripening: 10, eating: 'Dez–Apr', taste: 'säuerlich, herb', usage: 'Küche' },
  { id: '00000000-0000-4000-a000-000000000093', name: 'Schöner von Nordhausen', ripening: 10, eating: 'Dez–Apr', taste: 'säuerlich, erfrischend', usage: 'Küche, Tafel' },
  { id: '00000000-0000-4000-a000-000000000094', name: 'Josef Musch', ripening: 10, eating: 'Dez–Mär', taste: 'säuerlich, erfrischend', usage: 'Tafel, Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000095', name: 'Pilot', ripening: 10, eating: 'Jan–Apr', taste: 'süßsäuerlich, aromatisch', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000096', name: 'Altländer Pfannkuchenapfel', ripening: 10, eating: 'Jan–Mai', taste: 'säuerlich, erfrischend', usage: 'Küche, Tafel' },
  { id: '00000000-0000-4000-a000-000000000097', name: 'Sulinger Grünling', ripening: 10, eating: 'Jan–Mai', taste: 'säuerlich, erfrischend', usage: 'Küche, Tafel' },
  { id: '00000000-0000-4000-a000-000000000098', name: 'Boikenapfel', synonyms: 'Boiken', ripening: 10, eating: 'Jan–Mai', taste: 'säuerlich, erfrischend', usage: 'Küche, Saft, Tafel' },
  { id: '00000000-0000-4000-a000-000000000099', name: 'Riesenboiken', ripening: 10, eating: 'Dez–Apr', taste: 'säuerlich, erfrischend', usage: 'Küche, Most, Tafel' },
  { id: '00000000-0000-4000-a000-000000000100', name: 'Champagner Renette', synonyms: 'Champagnerrenette', ripening: 10, eating: 'Feb–Jun', taste: 'feinsäuerlich, erfrischend, saftig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000101', name: 'Luxemburger Renette', ripening: 10, eating: 'Jan–Jun', taste: 'säuerlich, später süßsäuerlich, wenig Aroma', usage: 'Küche, Most, Tafel' },
  { id: '00000000-0000-4000-a000-000000000102', name: 'Welschisner', synonyms: 'Großer Böhmischer Brünnerling, Welschecker', ripening: 10, eating: 'Dez–Mai', taste: 'säuerlich, erfrischend', usage: 'Most, Küche, Tafel' },
  // ── Most- und Wirtschaftsäpfel ───────────────────────────────────────────
  { id: '00000000-0000-4000-a000-000000000103', name: 'Roter Trierer Weinapfel', synonyms: 'Trierer Weinapfel', ripening: 10, eating: 'Jan–Jun', taste: 'stark säuerlich, herb', usage: 'Most (Viez), Brand' },
  { id: '00000000-0000-4000-a000-000000000104', name: 'Börtlinger Weinapfel', ripening: 10, eating: 'Dez–Mär', taste: 'säuerlich, herb', usage: 'Most' },
  { id: '00000000-0000-4000-a000-000000000105', name: 'Erbachhofer', synonyms: 'Erbachhofer Mostapfel', ripening: 10, eating: 'Nov–Feb', taste: 'säuerlich, herb', usage: 'Most' },
  { id: '00000000-0000-4000-a000-000000000106', name: 'Sonnenwirtsapfel', ripening: 10, eating: 'Nov–Feb', taste: 'säuerlich, mild', usage: 'Most, Küche' },
  { id: '00000000-0000-4000-a000-000000000107', name: 'Martens Sämling', ripening: 10, eating: 'Jan–Mai', taste: 'säuerlich, erfrischend', usage: 'Most, Küche' },
  { id: '00000000-0000-4000-a000-000000000108', name: 'Lohrer Rambur', ripening: 10, eating: 'Dez–Apr', taste: 'säuerlich, herb-frisch', usage: 'Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000109', name: 'Gehrers Rambur', ripening: 10, eating: 'Dez–Mär', taste: 'säuerlich', usage: 'Most, Küche' },
  { id: '00000000-0000-4000-a000-000000000110', name: 'Kloppenheimer Streifling', ripening: 10, eating: 'Dez–Mär', taste: 'säuerlich', usage: 'Most, Küche' },
  { id: '00000000-0000-4000-a000-000000000111', name: 'Roter Stettiner', synonyms: 'Stettiner', ripening: 10, eating: 'Jan–Mai', taste: 'säuerlich, wenig Aroma', usage: 'Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000112', name: 'Pommerscher Krummstiel', ripening: 10, eating: 'Jan–Mai', taste: 'säuerlich, später mild', usage: 'Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000113', name: 'Brauner Matapfel', synonyms: 'Matapfel, Kohlapfel', ripening: 10, eating: 'Jan–Mai', taste: 'säuerlich, herb', usage: 'Most, Küche' },
  // ── Birnen ─────────────────────────────────────────────────────────────
  { id: '00000000-0000-4000-a000-000000000114', species: 'birne', name: 'Bunte Julibirne', ripening: 7, eating: 'Jul–Aug', taste: 'süß, saftig, wenig Aroma', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000115', species: 'birne', name: 'Clapps Liebling', ripening: 8, eating: 'Aug–Sep', taste: 'süß, saftig, schwach würzig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000116', species: 'birne', name: 'Williams Christ', synonyms: 'Williams, Bon Chrétien, Bartlett', ripening: 8, eating: 'Aug–Sep', taste: 'süß, muskatartig, schmelzend', usage: 'Tafel, Konserve, Brand' },
  { id: '00000000-0000-4000-a000-000000000117', species: 'birne', name: 'Stuttgarter Geißhirtle', ripening: 8, eating: 'Aug–Sep', taste: 'süß, würzig, saftig', usage: 'Tafel, Dörrobst' },
  { id: '00000000-0000-4000-a000-000000000118', species: 'birne', name: 'Gute Graue', synonyms: 'Graue Herbstbutterbirne', ripening: 9, eating: 'Sep–Okt', taste: 'süß, würzig, saftig', usage: 'Tafel, Dörrobst' },
  { id: '00000000-0000-4000-a000-000000000119', species: 'birne', name: 'Gellerts Butterbirne', synonyms: 'Hardys Butterbirne', ripening: 9, eating: 'Sep–Okt', taste: 'süßsäuerlich, würzig, schmelzend', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000120', species: 'birne', name: 'Gute Luise', synonyms: 'Gute Luise von Avranches', ripening: 9, eating: 'Sep–Okt', taste: 'süß, würzig, saftig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000121', species: 'birne', name: 'Köstliche aus Charneux', synonyms: 'Bürgermeisterbirne', ripening: 9, eating: 'Okt–Nov', taste: 'süß, saftig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000122', species: 'birne', name: 'Alexander Lucas', ripening: 9, eating: 'Okt–Dez', taste: 'süß, saftig, mild', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000123', species: 'birne', name: 'Conference', ripening: 9, eating: 'Okt–Dez', taste: 'süß, saftig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000124', species: 'birne', name: 'Schweizerhose', ripening: 9, eating: 'Sep–Okt', taste: 'süß, saftig', usage: 'Tafel, Most' },
  { id: '00000000-0000-4000-a000-000000000125', species: 'birne', name: 'Oberösterreichische Weinbirne', ripening: 9, eating: 'Sep–Okt', taste: 'herb, säuerlich', usage: 'Most' },
  { id: '00000000-0000-4000-a000-000000000126', species: 'birne', name: 'Schweizer Wasserbirne', ripening: 9, eating: 'Sep–Okt', taste: 'süß, sehr saftig', usage: 'Most, Dörrobst' },
  { id: '00000000-0000-4000-a000-000000000127', species: 'birne', name: 'Kirchensaller Mostbirne', ripening: 9, eating: 'Sep–Okt', taste: 'herb, gerbstoffreich', usage: 'Most', notes: 'Auch als Unterlage für Birnen-Hochstämme verwendet.' },
  { id: '00000000-0000-4000-a000-000000000128', species: 'birne', name: 'Palmischbirne', ripening: 9, eating: 'Sep', taste: 'süß, gerbstoffarm', usage: 'Most, Brand' },
  { id: '00000000-0000-4000-a000-000000000129', species: 'birne', name: 'Vereinsdechantsbirne', ripening: 10, eating: 'Okt–Dez', taste: 'süß, würzig, schmelzend', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000130', species: 'birne', name: 'Pastorenbirne', ripening: 10, eating: 'Nov–Jan', taste: 'süßsäuerlich, saftig', usage: 'Küche, Tafel' },
  { id: '00000000-0000-4000-a000-000000000131', species: 'birne', name: 'Gräfin von Paris', ripening: 10, eating: 'Dez–Feb', taste: 'süß, würzig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000132', species: 'birne', name: 'Nordhäuser Winterforelle', ripening: 10, eating: 'Dez–Feb', taste: 'süßsäuerlich, würzig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000133', species: 'birne', name: 'Madame Verté', ripening: 10, eating: 'Dez–Feb', taste: 'süß, würzig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000134', species: 'birne', name: 'Großer Katzenkopf', synonyms: 'Katzenkopf', ripening: 10, eating: 'Dez–Mär', taste: 'herb, roh kaum essbar', usage: 'Küche (Kochbirne)' },
  // ── Süßkirschen (Reife zusätzlich in Kirschwochen, je nach Lage und Jahr) ──
  { id: '00000000-0000-4000-a000-000000000135', species: 'suesskirsche', name: 'Kassins Frühe', synonyms: 'Kassins Frühe Herzkirsche', ripening: 6, eating: 'Jun', taste: 'süß, weich, saftig (Herzkirsche)', usage: 'Tafel', notes: '2. Kirschwoche.' },
  { id: '00000000-0000-4000-a000-000000000136', species: 'suesskirsche', name: 'Sam', ripening: 6, eating: 'Jun–Jul', taste: 'süß, aromatisch, fest', usage: 'Tafel', notes: '3.–4. Kirschwoche.' },
  { id: '00000000-0000-4000-a000-000000000137', species: 'suesskirsche', name: 'Büttners Rote Knorpelkirsche', synonyms: 'Büttners Späte Rote Knorpelkirsche', ripening: 7, eating: 'Jul', taste: 'süß, fest, gelb mit roter Backe', usage: 'Tafel, Konserve', notes: '4.–5. Kirschwoche.' },
  { id: '00000000-0000-4000-a000-000000000138', species: 'suesskirsche', name: 'Große Schwarze Knorpelkirsche', ripening: 7, eating: 'Jul', taste: 'süß, würzig, fest', usage: 'Tafel, Konserve', notes: '5. Kirschwoche.' },
  { id: '00000000-0000-4000-a000-000000000139', species: 'suesskirsche', name: 'Hedelfinger Riesenkirsche', synonyms: 'Hedelfinger', ripening: 7, eating: 'Jul', taste: 'süß, würzig, fest', usage: 'Tafel, Konserve', notes: '5.–6. Kirschwoche.' },
  { id: '00000000-0000-4000-a000-000000000140', species: 'suesskirsche', name: 'Kordia', ripening: 7, eating: 'Jul', taste: 'süß, aromatisch, sehr fest', usage: 'Tafel', notes: '5.–6. Kirschwoche.' },
  { id: '00000000-0000-4000-a000-000000000141', species: 'suesskirsche', name: 'Schneiders Späte Knorpelkirsche', ripening: 7, eating: 'Jul', taste: 'süß, aromatisch, sehr fest', usage: 'Tafel', notes: '5.–6. Kirschwoche.' },
  { id: '00000000-0000-4000-a000-000000000142', species: 'suesskirsche', name: 'Regina', ripening: 7, eating: 'Jul', taste: 'süß, fest, platzfest', usage: 'Tafel', notes: '6.–7. Kirschwoche.' },
  // ── Sauerkirschen ──
  { id: '00000000-0000-4000-a000-000000000143', species: 'sauerkirsche', name: 'Ludwigs Frühe', synonyms: 'Diemitzer Amarelle', ripening: 6, eating: 'Jun', taste: 'säuerlich, hellrot (Amarelle)', usage: 'Küche, Saft', notes: 'Frühe Sauerkirsche, 3.–4. Kirschwoche.' },
  { id: '00000000-0000-4000-a000-000000000144', species: 'sauerkirsche', name: 'Morellenfeuer', ripening: 7, eating: 'Jul', taste: 'säuerlich, aromatisch, dunkelrot', usage: 'Tafel, Küche, Saft' },
  { id: '00000000-0000-4000-a000-000000000145', species: 'sauerkirsche', name: 'Schattenmorelle', synonyms: 'Große Lange Lotkirsche', ripening: 7, eating: 'Jul–Aug', taste: 'sauer, aromatisch', usage: 'Küche, Konserve, Saft', notes: 'Späte Sauerkirsche, 6.–7. Kirschwoche; anfällig für Monilia-Spitzendürre.' },
  // ── Zwetschgen und Pflaumen ──
  { id: '00000000-0000-4000-a000-000000000146', species: 'zwetschge', name: 'Katinka', ripening: 7, eating: 'Jul–Aug', taste: 'süßsäuerlich, steinlösend', usage: 'Tafel, Kuchen' },
  { id: '00000000-0000-4000-a000-000000000147', species: 'zwetschge', name: 'Ersinger Frühzwetschge', synonyms: 'Ersinger', ripening: 8, eating: 'Jul–Aug', taste: 'süßsäuerlich, saftig', usage: 'Tafel, Kuchen' },
  { id: '00000000-0000-4000-a000-000000000148', species: 'zwetschge', name: 'Bühler Frühzwetschge', synonyms: 'Bühler', ripening: 8, eating: 'Aug', taste: 'süßsäuerlich, saftig', usage: 'Tafel, Kuchen, Mus' },
  { id: '00000000-0000-4000-a000-000000000149', species: 'zwetschge', name: 'Wangenheims Frühzwetschge', synonyms: 'Wangenheims', ripening: 8, eating: 'Aug–Sep', taste: 'süß, würzig, steinlösend', usage: 'Tafel, Kuchen, Mus' },
  { id: '00000000-0000-4000-a000-000000000150', species: 'zwetschge', name: 'Hanita', ripening: 8, eating: 'Aug–Sep', taste: 'süß, aromatisch, steinlösend', usage: 'Tafel, Kuchen' },
  { id: '00000000-0000-4000-a000-000000000151', species: 'zwetschge', name: 'Cacaks Schöne', synonyms: 'Čačaks Schöne, Čačanska lepotica', ripening: 8, eating: 'Aug–Sep', taste: 'süßsäuerlich, saftig', usage: 'Tafel, Kuchen' },
  { id: '00000000-0000-4000-a000-000000000152', species: 'zwetschge', name: 'Ontariopflaume', synonyms: 'Ontario-Pflaume', ripening: 8, eating: 'Aug', taste: 'süß, saftig, gelb', usage: 'Tafel, Mus' },
  { id: '00000000-0000-4000-a000-000000000153', species: 'zwetschge', name: 'Hauszwetschge', synonyms: 'Bauernzwetschge, Gewöhnliche Hauszwetschge', ripening: 9, eating: 'Sep–Okt', taste: 'süßsäuerlich, würzig, steinlösend', usage: 'Tafel, Kuchen, Mus, Dörrobst, Brand', notes: 'Sammelbegriff für zahlreiche regionale Typen.' },
  // ── Mirabellen und Renekloden ──
  { id: '00000000-0000-4000-a000-000000000154', species: 'mirabelle', name: 'Große Grüne Reneklode', synonyms: 'Grüne Reneklode, Reine Claude Verte', ripening: 8, eating: 'Aug', taste: 'sehr süß, saftig, aromatisch', usage: 'Tafel, Konserve' },
  { id: '00000000-0000-4000-a000-000000000155', species: 'mirabelle', name: 'Nancy-Mirabelle', synonyms: 'Mirabelle von Nancy', ripening: 8, eating: 'Aug', taste: 'sehr süß, aromatisch', usage: 'Tafel, Konserve, Kuchen, Brand' },
  { id: '00000000-0000-4000-a000-000000000156', species: 'mirabelle', name: 'Mirabelle von Metz', ripening: 8, eating: 'Aug–Sep', taste: 'süß, aromatisch, kleinfrüchtig', usage: 'Tafel, Konserve, Brand' },
  // ── Quitten ──
  { id: '00000000-0000-4000-a000-000000000157', species: 'quitte', name: 'Konstantinopeler Apfelquitte', ripening: 10, eating: 'Okt–Dez', taste: 'herb-aromatisch, roh ungenießbar', usage: 'Gelee, Saft, Brand', notes: 'Apfelquitte.' },
  { id: '00000000-0000-4000-a000-000000000158', species: 'quitte', name: 'Portugiesische Birnenquitte', ripening: 10, eating: 'Okt–Nov', taste: 'aromatisch, roh ungenießbar', usage: 'Gelee, Saft, Kompott', notes: 'Birnenquitte.' },
  { id: '00000000-0000-4000-a000-000000000159', species: 'quitte', name: 'Bereczki', synonyms: 'Vranja', ripening: 10, eating: 'Okt–Nov', taste: 'aromatisch, roh ungenießbar', usage: 'Gelee, Saft, Kompott', notes: 'Großfrüchtige Birnenquitte.' },
  { id: '00000000-0000-4000-a000-000000000160', species: 'quitte', name: 'Cydora Robusta', ripening: 10, eating: 'Okt–Nov', taste: 'süßsäuerlich, aromatisch, roh ungenießbar', usage: 'Gelee, Saft, Kompott', notes: 'Birnenquitte aus Geisenheim, gilt als robust; neigt zu Fleischbräune, zügig verarbeiten.' },
  // ── Walnüsse (Genussreife = Lagerzeit der getrockneten Nüsse) ──
  { id: '00000000-0000-4000-a000-000000000161', species: 'walnuss', name: 'Geisenheimer Nr. 26', synonyms: 'Nr. 26', ripening: 10, eating: 'Okt–Mär', taste: 'nussig, mild', usage: 'Frischverzehr, Backen', notes: 'Spät austreibend und spät reifend, robust, selbstfruchtbar.' },
  { id: '00000000-0000-4000-a000-000000000162', species: 'walnuss', name: 'Weinsberg 1', ripening: 10, eating: 'Okt–Mär', taste: 'nussig, mild', usage: 'Frischverzehr, Backen', notes: 'Mittlere bis späte Reife, schwach bis mittelstark wachsend.' },
];

/**
 * Blütezeit und Ploidie der mitgelieferten Apfelsorten (Nr. → [Blüte, Ploidie]).
 * Nur fachlich belegte Werte, sonst leer:
 *  - Blütezeit: BUND Lemgo, „Übersicht über die Befruchtungsverhältnisse der
 *    Apfelsorten“ (nach Rudloff/Schanderl u. a.); „sehr spät“ → spät.
 *  - triploid: LWG Bayern, „Apfelsorten – auch noch für rauere Lagen“ (Biesterfelder,
 *    Bohnapfel, Boskoop/Roter Boskoop, Jakob Fischer, Jakob Lebel, Kaiser Wilhelm,
 *    Winterrambur, Zabergäu Renette); BUND-Tabelle (* = triploid: Blenheim, Coulons
 *    Renette, Holsteiner Cox, Horneburger Pfannkuchen, Jonagold, Welschisner, Kaiser
 *    Wilhelm, Bohnapfel, Zabergäu); Stadt Pforzheim, Sortenliste Apfel (Brettacher);
 *    Gravensteiner und Kanadarenette (allgemein als triploid geführt, u. a. Austria-Forum).
 *  - diploid nur bei ausdrücklich als Befruchter geführten Sorten (BUND: Cox, Oldenburg,
 *    Goldparmäne, Landsberger Renette, Ontario, Weißer Klarapfel; Pforzheim: Winterglockenapfel).
 * Birnen, Steinobst, Quitte und Walnuss bleiben leer (keine gesicherte Quelle bzw.
 * Befruchtung dort eher über Selbstfruchtbarkeit geregelt).
 */
const POLLINATION_DATA: Record<number, [BloomTime | null, (2 | 3)?]> = {
  1: ['frueh_mittel', 2], // Weißer Klarapfel
  2: ['frueh_mittel'], // James Grieve
  3: ['frueh_mittel', 3], // Gravensteiner
  4: ['frueh_mittel'], // Dülmener Rosenapfel
  5: ['frueh', 2], // Geheimrat Dr. Oldenburg
  6: ['mittel'], // Danziger Kantapfel
  7: ['mittel'], // Kardinal Bea
  8: ['mittel', 2], // Cox Orange
  9: ['spaet'], // Elstar
  10: ['mittel_spaet', 2], // Goldparmäne
  11: ['mittel_spaet', 3], // Jakob Lebel
  12: ['frueh_mittel', 2], // Landsberger Renette
  13: ['mittel_spaet'], // Prinz Albrecht von Preußen
  14: ['spaet'], // Rote Sternrenette
  16: ['mittel', 3], // Schöner aus Boskoop
  17: ['mittel', 3], // Kaiser Wilhelm
  18: ['mittel_spaet', 3], // Rheinischer Winterrambur
  19: ['mittel', 3], // Rheinischer Bohnapfel
  20: ['spaet'], // Bittenfelder Sämling
  21: ['mittel_spaet', 3], // Brettacher
  22: ['mittel_spaet'], // Freiherr von Berlepsch
  23: ['frueh_mittel'], // Finkenwerder Herbstprinz
  24: ['mittel'], // Hauxapfel
  25: ['mittel'], // Idared
  26: ['mittel_spaet', 3], // Jonagold
  27: ['mittel_spaet'], // Roter Eiserapfel
  29: ['mittel', 2], // Winterglockenapfel
  30: ['mittel', 3], // Zabergäu Renette
  31: ['mittel_spaet', 2], // Ontario
  32: ['mittel', 3], // Roter Boskoop
  33: ['frueh'], // Roter Astrachan
  34: ['frueh'], // Pfirsichroter Sommerapfel
  35: ['frueh'], // Charlamowsky
  37: ['mittel'], // Gelber Richard
  38: ['mittel'], // Croncels
  39: ['frueh', 3], // Jakob Fischer
  40: ['frueh'], // Alkmene
  41: ['mittel'], // Ernst Bosch
  42: ['spaet'], // Ellisons Orange
  43: ['frueh_mittel'], // Kaiser Alexander
  44: ['frueh_mittel'], // Geflammter Kardinal
  45: ['frueh'], // Schöner aus Herrnhut
  46: ['mittel'], // Prinzenapfel
  47: ['mittel'], // Roter Herbstkalvill
  48: ['frueh_mittel'], // Signe Tillisch
  49: ['frueh_mittel', 3], // Biesterfelder Renette
  51: ['spaet'], // Grahams Jubiläumsapfel
  52: ['mittel'], // Gelber Edelapfel
  53: ['spaet'], // Maunzenapfel
  55: ['mittel_spaet', 3], // Holsteiner Cox
  56: ['mittel_spaet'], // Ingrid Marie
  58: ['mittel'], // Reanda
  59: ['mittel'], // Remo
  61: ['mittel_spaet'], // Gelber Bellefleur
  62: ['spaet'], // Roter Bellefleur
  63: ['frueh_mittel'], // Ananasrenette
  64: ['mittel_spaet', 3], // Goldrenette von Blenheim
  65: ['mittel'], // Harberts Renette
  66: ['frueh_mittel', 3], // Coulons Renette
  67: ['spaet'], // Luiken
  68: ['mittel_spaet'], // Gewürzluiken
  70: ['mittel_spaet'], // Florina
  71: ['mittel_spaet'], // Zuccalmaglios Renette
  73: ['frueh_mittel'], // Bismarckapfel
  74: ['mittel_spaet', 3], // Kanadarenette
  75: ['mittel_spaet'], // Edelborsdorfer
  76: ['mittel'], // Muskatrenette
  77: ['frueh_mittel'], // Minister von Hammerstein
  78: ['mittel'], // Schweizer Orangenapfel
  79: ['spaet'], // Engelsberger Renette
  80: ['mittel_spaet'], // Weißer Wintertaffetapfel
  81: ['spaet'], // Rewena
  82: ['mittel'], // Winterzitronenapfel
  83: ['frueh_mittel'], // Baumanns Renette
  84: ['mittel'], // Kasseler Renette
  85: ['mittel'], // Weidners Goldrenette
  86: ['mittel'], // Schmidtberger Renette
  87: ['spaet'], // Krügers Dickstiel
  88: ['mittel'], // Purpurroter Cousinot
  89: ['mittel_spaet'], // Rheinischer Krummstiel
  92: ['mittel_spaet', 3], // Horneburger Pfannkuchen
  93: ['mittel'], // Schöner von Nordhausen
  94: ['mittel'], // Josef Musch
  96: ['mittel_spaet'], // Altländer Pfannkuchenapfel
  98: ['spaet'], // Boikenapfel
  99: ['spaet'], // Riesenboiken
  100: ['mittel_spaet'], // Champagner Renette
  101: ['spaet'], // Luxemburger Renette
  102: ['frueh_mittel', 3], // Welschisner
  103: ['mittel_spaet'], // Roter Trierer Weinapfel
  104: ['mittel_spaet'], // Börtlinger Weinapfel
  108: ['mittel'], // Lohrer Rambur (= Schwaikheimer Rambur)
  109: ['frueh'], // Gehrers Rambur
  111: ['mittel'], // Roter Stettiner
  112: ['mittel_spaet'], // Pommerscher Krummstiel
};

export const VARIETY_SEED: SeedVariety[] = BASE_SEED.map((v) => {
  const d = POLLINATION_DATA[Number(v.id.slice(BUILTIN_VARIETY_PREFIX.length))];
  if (!d) return v;
  return { ...v, ...(d[0] ? { bloom: d[0] } : {}), ...(d[1] ? { ploidy: d[1] } : {}) };
});

/** Spaltenwerte einer mitgelieferten Sorte (gleiche Spaltennamen in App und Cloud). */
export function seedVarietyColumns(v: SeedVariety) {
  return {
    name: v.name,
    synonyms: v.synonyms ?? null,
    ripening_month: v.ripening,
    eating_ripeness: v.eating,
    taste: v.taste,
    usage: v.usage,
    species: v.species ?? 'apfel',
    notes: v.notes ?? null,
    bloom: v.bloom ?? null,
    ploidy: v.ploidy ?? null,
  };
}

/**
 * Prüfsumme über die mitgelieferte Liste (FNV-1a, 32 Bit). Ändert sich bei jeder
 * inhaltlichen Änderung; die App gleicht die Sorten nur dann erneut ab.
 */
export function varietySeedFingerprint(seed: readonly SeedVariety[] = VARIETY_SEED): string {
  const text = JSON.stringify(seed.map((v) => [v.id, v.name, v.synonyms ?? null, v.ripening, v.eating, v.taste, v.usage, v.species ?? 'apfel', v.notes ?? null, v.bloom ?? null, v.ploidy ?? null]));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${seed.length}-${h.toString(16).padStart(8, '0')}`;
}

/**
 * SQLite-Abgleich (App) für eine mitgelieferte Sorte: neu einfügen oder – nur
 * bei mitgelieferten Einträgen (is_custom = 0) und nur bei echter Änderung –
 * aktualisieren. Eigene Sorten bleiben unberührt; IDs werden nie geändert.
 * Parameter: siehe builtinVarietyUpsertParams.
 */
export const BUILTIN_VARIETY_UPSERT_SQL = `INSERT INTO varieties (id, name, synonyms, ripening_month, eating_ripeness, taste, usage, species, notes, bloom, ploidy, is_custom, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name, synonyms = excluded.synonyms, ripening_month = excluded.ripening_month,
  eating_ripeness = excluded.eating_ripeness, taste = excluded.taste, usage = excluded.usage,
  species = excluded.species, notes = excluded.notes, bloom = excluded.bloom, ploidy = excluded.ploidy, updated_at = excluded.updated_at
WHERE varieties.is_custom = 0 AND (
  varieties.name IS NOT excluded.name OR varieties.synonyms IS NOT excluded.synonyms
  OR varieties.ripening_month IS NOT excluded.ripening_month OR varieties.eating_ripeness IS NOT excluded.eating_ripeness
  OR varieties.taste IS NOT excluded.taste OR varieties.usage IS NOT excluded.usage
  OR varieties.species IS NOT excluded.species OR varieties.notes IS NOT excluded.notes
  OR varieties.bloom IS NOT excluded.bloom OR varieties.ploidy IS NOT excluded.ploidy
)`;

export function builtinVarietyUpsertParams(v: SeedVariety, now: string): (string | number | null)[] {
  const c = seedVarietyColumns(v);
  return [v.id, c.name, c.synonyms, c.ripening_month, c.eating_ripeness, c.taste, c.usage, c.species, c.notes, c.bloom, c.ploidy, now, now];
}
