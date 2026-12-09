/**
 * Mitgelieferte Grundliste verbreiteter Apfelsorten im Streuobstbau.
 * Pflückreife als Hauptmonat (für Filter wie „Pflückreife im Oktober“).
 *
 * Die IDs sind fest vergeben und auf allen Geräten und Servern gleich. Nur so
 * zeigen synchronisierte Sorten-Zuordnungen (grafts.variety_id) überall auf
 * dieselbe Sorte. Neue Sorten bekommen immer eine neue, fortlaufende ID;
 * vorhandene IDs werden nie geändert oder wiederverwendet.
 */
export type SeedVariety = {
  id: string;
  name: string;
  synonyms?: string;
  ripening: number;
  eating: string;
  taste: string;
  usage: string;
};

export const BUILTIN_VARIETY_PREFIX = '00000000-0000-4000-a000-';

export const isBuiltinVarietyId = (id: string | null | undefined) => !!id && id.startsWith(BUILTIN_VARIETY_PREFIX);

export const VARIETY_SEED: SeedVariety[] = [
  { id: '00000000-0000-4000-a000-000000000001', name: 'Weißer Klarapfel', synonyms: 'Klarapfel, Augustapfel', ripening: 7, eating: 'Jul–Aug', taste: 'säuerlich, erfrischend, wird schnell mehlig', usage: 'Tafel, Mus' },
  { id: '00000000-0000-4000-a000-000000000002', name: 'James Grieve', ripening: 8, eating: 'Aug–Okt', taste: 'saftig, süßsäuerlich, aromatisch', usage: 'Tafel, Saft' },
  { id: '00000000-0000-4000-a000-000000000003', name: 'Gravensteiner', ripening: 8, eating: 'Sep–Nov', taste: 'würzig-aromatisch, süßsäuerlich', usage: 'Tafel, Küche, Saft' },
  { id: '00000000-0000-4000-a000-000000000004', name: 'Dülmener Rosenapfel', ripening: 9, eating: 'Sep–Nov', taste: 'süßsäuerlich, leicht würzig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000005', name: 'Geheimrat Dr. Oldenburg', ripening: 9, eating: 'Sep–Nov', taste: 'saftig, süßsäuerlich', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000006', name: 'Danziger Kantapfel', ripening: 9, eating: 'Okt–Dez', taste: 'weinsäuerlich, saftig', usage: 'Tafel, Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000007', name: 'Kardinal Bea', ripening: 9, eating: 'Okt–Dez', taste: 'süßsäuerlich, leicht würzig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000008', name: 'Cox Orange', synonyms: "Cox's Orangenrenette", ripening: 9, eating: 'Okt–Jan', taste: 'sehr aromatisch, süßsäuerlich', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000009', name: 'Elstar', ripening: 9, eating: 'Okt–Jan', taste: 'süßsäuerlich, aromatisch', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000010', name: 'Goldparmäne', synonyms: 'Wintergoldparmäne', ripening: 9, eating: 'Okt–Jan', taste: 'nussig, würzig, süß', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000011', name: 'Jakob Lebel', ripening: 9, eating: 'Okt–Dez', taste: 'säuerlich, erfrischend', usage: 'Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000012', name: 'Landsberger Renette', ripening: 9, eating: 'Okt–Jan', taste: 'saftig, mild süßsäuerlich', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000013', name: 'Prinz Albrecht von Preußen', ripening: 9, eating: 'Okt–Jan', taste: 'mild, süßsäuerlich', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000014', name: 'Rote Sternrenette', ripening: 9, eating: 'Nov–Jan', taste: 'süßsäuerlich, leicht würzig', usage: 'Tafel, Dekoration' },
  { id: '00000000-0000-4000-a000-000000000015', name: 'Schafsnase', ripening: 9, eating: 'Okt–Jan', taste: 'mild süß, wenig Säure', usage: 'Tafel, Küche, Dörrobst' },
  { id: '00000000-0000-4000-a000-000000000016', name: 'Schöner aus Boskoop', synonyms: 'Boskoop, Roter Boskoop', ripening: 10, eating: 'Dez–Apr', taste: 'kräftig säuerlich, aromatisch', usage: 'Tafel, Backen, Saft' },
  { id: '00000000-0000-4000-a000-000000000017', name: 'Kaiser Wilhelm', ripening: 10, eating: 'Nov–Mär', taste: 'süßsäuerlich, nussig', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000018', name: 'Rheinischer Winterrambur', ripening: 10, eating: 'Dez–Mär', taste: 'säuerlich, kräftig', usage: 'Küche, Most' },
  { id: '00000000-0000-4000-a000-000000000019', name: 'Rheinischer Bohnapfel', synonyms: 'Bohnapfel', ripening: 10, eating: 'Feb–Jun', taste: 'säuerlich, herb', usage: 'Most, Küche' },
  { id: '00000000-0000-4000-a000-000000000020', name: 'Bittenfelder Sämling', synonyms: 'Bittenfelder', ripening: 10, eating: 'Dez–Mär', taste: 'säuerlich-herb', usage: 'Most, Saft' },
  { id: '00000000-0000-4000-a000-000000000021', name: 'Brettacher', ripening: 10, eating: 'Jan–Mai', taste: 'säuerlich, erfrischend', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000022', name: 'Freiherr von Berlepsch', synonyms: 'Berlepsch, Goldrenette Freiherr von Berlepsch', ripening: 10, eating: 'Dez–Mär', taste: 'würzig, säuerlich, sehr vitaminreich', usage: 'Tafel, Saft' },
  { id: '00000000-0000-4000-a000-000000000023', name: 'Finkenwerder Herbstprinz', ripening: 10, eating: 'Nov–Feb', taste: 'süßsäuerlich, aromatisch', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000024', name: 'Hauxapfel', ripening: 10, eating: 'Jan–Apr', taste: 'säuerlich', usage: 'Most, Küche' },
  { id: '00000000-0000-4000-a000-000000000025', name: 'Idared', ripening: 10, eating: 'Dez–Apr', taste: 'mild säuerlich', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000026', name: 'Jonagold', ripening: 10, eating: 'Nov–Mär', taste: 'süß, aromatisch', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000027', name: 'Roter Eiserapfel', ripening: 10, eating: 'Jan–Jun', taste: 'säuerlich, wenig Aroma', usage: 'Most, Küche' },
  { id: '00000000-0000-4000-a000-000000000028', name: 'Topaz', ripening: 10, eating: 'Nov–Mär', taste: 'süßsäuerlich, kräftig', usage: 'Tafel' },
  { id: '00000000-0000-4000-a000-000000000029', name: 'Winterglockenapfel', synonyms: 'Glockenapfel', ripening: 10, eating: 'Jan–Mai', taste: 'säuerlich, erfrischend', usage: 'Tafel, Küche' },
  { id: '00000000-0000-4000-a000-000000000030', name: 'Zabergäu Renette', ripening: 10, eating: 'Nov–Mär', taste: 'würzig, säuerlich', usage: 'Tafel, Küche, Saft' },
  { id: '00000000-0000-4000-a000-000000000031', name: 'Ontario', ripening: 10, eating: 'Jan–Mai', taste: 'saftig, säuerlich', usage: 'Tafel, Küche' },
];
