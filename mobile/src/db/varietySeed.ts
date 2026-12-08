/**
 * Mitgelieferte Grundliste verbreiteter Apfelsorten im Streuobstbau.
 * Pflückreife als Hauptmonat (für Filter wie „Pflückreife im Oktober“).
 * Eigene Sorten lassen sich in der App jederzeit ergänzen.
 */
export type SeedVariety = {
  name: string;
  synonyms?: string;
  ripening: number;
  eating: string;
  taste: string;
  usage: string;
};

export const VARIETY_SEED: SeedVariety[] = [
  { name: 'Weißer Klarapfel', synonyms: 'Klarapfel, Augustapfel', ripening: 7, eating: 'Jul–Aug', taste: 'säuerlich, erfrischend, wird schnell mehlig', usage: 'Tafel, Mus' },
  { name: 'James Grieve', ripening: 8, eating: 'Aug–Okt', taste: 'saftig, süßsäuerlich, aromatisch', usage: 'Tafel, Saft' },
  { name: 'Gravensteiner', ripening: 8, eating: 'Sep–Nov', taste: 'würzig-aromatisch, süßsäuerlich', usage: 'Tafel, Küche, Saft' },
  { name: 'Dülmener Rosenapfel', ripening: 9, eating: 'Sep–Nov', taste: 'süßsäuerlich, leicht würzig', usage: 'Tafel, Küche' },
  { name: 'Geheimrat Dr. Oldenburg', ripening: 9, eating: 'Sep–Nov', taste: 'saftig, süßsäuerlich', usage: 'Tafel, Küche' },
  { name: 'Danziger Kantapfel', ripening: 9, eating: 'Okt–Dez', taste: 'weinsäuerlich, saftig', usage: 'Tafel, Küche, Most' },
  { name: 'Kardinal Bea', ripening: 9, eating: 'Okt–Dez', taste: 'süßsäuerlich, leicht würzig', usage: 'Tafel, Küche' },
  { name: 'Cox Orange', synonyms: "Cox's Orangenrenette", ripening: 9, eating: 'Okt–Jan', taste: 'sehr aromatisch, süßsäuerlich', usage: 'Tafel' },
  { name: 'Elstar', ripening: 9, eating: 'Okt–Jan', taste: 'süßsäuerlich, aromatisch', usage: 'Tafel' },
  { name: 'Goldparmäne', synonyms: 'Wintergoldparmäne', ripening: 9, eating: 'Okt–Jan', taste: 'nussig, würzig, süß', usage: 'Tafel, Küche' },
  { name: 'Jakob Lebel', ripening: 9, eating: 'Okt–Dez', taste: 'säuerlich, erfrischend', usage: 'Küche, Most' },
  { name: 'Landsberger Renette', ripening: 9, eating: 'Okt–Jan', taste: 'saftig, mild süßsäuerlich', usage: 'Tafel, Küche' },
  { name: 'Prinz Albrecht von Preußen', ripening: 9, eating: 'Okt–Jan', taste: 'mild, süßsäuerlich', usage: 'Tafel, Küche' },
  { name: 'Rote Sternrenette', ripening: 9, eating: 'Nov–Jan', taste: 'süßsäuerlich, leicht würzig', usage: 'Tafel, Dekoration' },
  { name: 'Schafsnase', ripening: 9, eating: 'Okt–Jan', taste: 'mild süß, wenig Säure', usage: 'Tafel, Küche, Dörrobst' },
  { name: 'Schöner aus Boskoop', synonyms: 'Boskoop, Roter Boskoop', ripening: 10, eating: 'Dez–Apr', taste: 'kräftig säuerlich, aromatisch', usage: 'Tafel, Backen, Saft' },
  { name: 'Kaiser Wilhelm', ripening: 10, eating: 'Nov–Mär', taste: 'süßsäuerlich, nussig', usage: 'Tafel, Küche' },
  { name: 'Rheinischer Winterrambur', ripening: 10, eating: 'Dez–Mär', taste: 'säuerlich, kräftig', usage: 'Küche, Most' },
  { name: 'Rheinischer Bohnapfel', synonyms: 'Bohnapfel', ripening: 10, eating: 'Feb–Jun', taste: 'säuerlich, herb', usage: 'Most, Küche' },
  { name: 'Bittenfelder Sämling', synonyms: 'Bittenfelder', ripening: 10, eating: 'Dez–Mär', taste: 'säuerlich-herb', usage: 'Most, Saft' },
  { name: 'Brettacher', ripening: 10, eating: 'Jan–Mai', taste: 'säuerlich, erfrischend', usage: 'Tafel, Küche' },
  { name: 'Freiherr von Berlepsch', synonyms: 'Berlepsch, Goldrenette Freiherr von Berlepsch', ripening: 10, eating: 'Dez–Mär', taste: 'würzig, säuerlich, sehr vitaminreich', usage: 'Tafel, Saft' },
  { name: 'Finkenwerder Herbstprinz', ripening: 10, eating: 'Nov–Feb', taste: 'süßsäuerlich, aromatisch', usage: 'Tafel' },
  { name: 'Hauxapfel', ripening: 10, eating: 'Jan–Apr', taste: 'säuerlich', usage: 'Most, Küche' },
  { name: 'Idared', ripening: 10, eating: 'Dez–Apr', taste: 'mild säuerlich', usage: 'Tafel, Küche' },
  { name: 'Jonagold', ripening: 10, eating: 'Nov–Mär', taste: 'süß, aromatisch', usage: 'Tafel' },
  { name: 'Roter Eiserapfel', ripening: 10, eating: 'Jan–Jun', taste: 'säuerlich, wenig Aroma', usage: 'Most, Küche' },
  { name: 'Topaz', ripening: 10, eating: 'Nov–Mär', taste: 'süßsäuerlich, kräftig', usage: 'Tafel' },
  { name: 'Winterglockenapfel', synonyms: 'Glockenapfel', ripening: 10, eating: 'Jan–Mai', taste: 'säuerlich, erfrischend', usage: 'Tafel, Küche' },
  { name: 'Zabergäu Renette', ripening: 10, eating: 'Nov–Mär', taste: 'würzig, säuerlich', usage: 'Tafel, Küche, Saft' },
  { name: 'Ontario', ripening: 10, eating: 'Jan–Mai', taste: 'saftig, säuerlich', usage: 'Tafel, Küche' },
];
