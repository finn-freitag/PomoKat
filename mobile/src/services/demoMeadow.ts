import { backdatedYieldDate, boundsFromPoints, VARIETY_SEED, type LatLng } from '@pomokat/shared';
import { getDb } from '@/db/db';
import { getSettings, setSetting } from '@/db/repo';
import { todayIso } from '@/lib/date';
import { shortId, uuid } from '@/lib/id';
import { notifyChange } from '@/lib/store';

/**
 * Realistische Beispiel-Streuobstwiese zum sofortigen Ausprobieren nach dem
 * ersten App-Start (statt einer leeren Deutschland-Karte). Lässt sich jederzeit
 * mit einem Tipp wieder rückstandsfrei entfernen.
 */

const DEMO_POLYGON: LatLng[] = [
  { lat: 50.19915, lng: 8.95485 },
  { lat: 50.19922, lng: 8.95645 },
  { lat: 50.19852, lng: 8.95662 },
  { lat: 50.19836, lng: 8.95505 },
];

function findBuiltinVarietyId(nameSubstr: string): string | null {
  const lower = nameSubstr.toLowerCase();
  return VARIETY_SEED.find((v) => v.name.toLowerCase().includes(lower))?.id ?? null;
}

export async function createDemoMeadow(): Promise<{ meadowId: string; polygon: LatLng[] }> {
  const existingDemo = (await getSettings()).demoMeadowId;
  if (existingDemo) {
    await removeDemoMeadow();
  }

  const db = await getDb();
  const ts = new Date().toISOString();
  const today = todayIso();
  const thisYear = new Date().getFullYear();
  const meadowId = uuid();

  const boskoop = findBuiltinVarietyId('Boskoop');
  const goldparmaene = findBuiltinVarietyId('Goldparmäne');
  const jakobLebel = findBuiltinVarietyId('Jakob Lebel');
  const gravensteiner = findBuiltinVarietyId('Gravensteiner');
  const kaiserWilhelm = findBuiltinVarietyId('Kaiser Wilhelm');
  const gellerts = findBuiltinVarietyId('Gellerts Butterbirne');
  const hauszwetschge = findBuiltinVarietyId('Hauszwetschge');
  const bohnapfel = findBuiltinVarietyId('Bohnapfel');

  const demoTrees: {
    label: string;
    lat: number;
    lng: number;
    species: string;
    plantingYear: number | null;
    estimated?: number;
    stemForm: string;
    crownForm?: string | null;
    circCm?: number | null;
    vitality?: number | null;
    careState?: string | null;
    habitat?: string[] | null;
    damages?: Record<string, number> | null;
    notes?: string | null;
    grafts: {
      varietyId: string | null;
      workingName?: string | null;
      status: string;
      crownSection?: string | null;
      graftYear?: number | null;
      determinedBy?: string | null;
      notes?: string | null;
    }[];
    logs: { type: string; date: string; bonitur?: number | null; kg?: number | null; notes?: string | null }[];
    taskDue?: { type: string; due: string; notes: string };
  }[] = [
    {
      label: '1',
      lat: 50.19898,
      lng: 8.95518,
      species: 'apfel',
      plantingYear: 1968,
      estimated: 1,
      stemForm: 'hochstamm',
      crownForm: 'oeschberg_palmer',
      circCm: 168,
      vitality: 1,
      careState: 'gepflegt',
      habitat: ['hoehlen', 'nisthilfe'],
      notes: 'kräftiger Leitbaum mit Steinkauzröhre (Beispielbaum)',
      grafts: [{ varietyId: boskoop, status: 'gesichert', determinedBy: 'Pomologen-Verein', notes: 'Typische berostete Schale, Säure betont' }],
      logs: [
        { type: 'erhaltungsschnitt', date: `${thisYear - 1}-02-18`, notes: 'Wasserschosse moderat ausgedünnt' },
        { type: 'ertrag', date: backdatedYieldDate(thisYear - 3), bonitur: 5, kg: 140 },
        { type: 'ertrag', date: backdatedYieldDate(thisYear - 2), bonitur: 1, kg: 15 },
        { type: 'ertrag', date: backdatedYieldDate(thisYear - 1), bonitur: 4, kg: 110 },
        { type: 'ertrag', date: backdatedYieldDate(thisYear), bonitur: 2, kg: 35 },
      ],
    },
    {
      label: '2',
      lat: 50.19901,
      lng: 8.95562,
      species: 'apfel',
      plantingYear: 1984,
      stemForm: 'hochstamm',
      crownForm: 'pyramidenkrone',
      circCm: 118,
      vitality: 1,
      careState: 'gepflegt',
      notes: 'Wichtiger Befruchter für Boskoop und Jakob Lebel',
      grafts: [{ varietyId: goldparmaene, status: 'gesichert', determinedBy: 'Pomologen-Verein' }],
      logs: [
        { type: 'erhaltungsschnitt', date: `${thisYear}-02-10` },
        { type: 'ertrag', date: backdatedYieldDate(thisYear - 2), bonitur: 3, kg: 55 },
        { type: 'ertrag', date: backdatedYieldDate(thisYear - 1), bonitur: 4, kg: 75 },
      ],
    },
    {
      label: '3',
      lat: 50.19903,
      lng: 8.95608,
      species: 'apfel',
      plantingYear: 1975,
      estimated: 1,
      stemForm: 'hochstamm',
      circCm: 145,
      vitality: 2,
      careState: 'pflegerueckstand',
      damages: { mistel: 1 },
      grafts: [{ varietyId: jakobLebel, status: 'gesichert' }],
      logs: [{ type: 'erhaltungsschnitt', date: `${thisYear - 4}-01-22` }],
      taskDue: { type: 'mistel', due: today, notes: 'Einzelne Mistel im oberen Südast entfernen' },
    },
    {
      label: '4',
      lat: 50.19877,
      lng: 8.95524,
      species: 'apfel',
      plantingYear: 1992,
      stemForm: 'hochstamm',
      circCm: 98,
      vitality: 1,
      careState: 'gepflegt',
      notes: 'Mehrsortenbaum mit Nachveredelung am Südast',
      grafts: [
        { varietyId: gravensteiner, status: 'gesichert', crownSection: 'Hauptkrone' },
        { varietyId: kaiserWilhelm, status: 'verdacht', crownSection: 'Südast', graftYear: 2019 },
      ],
      logs: [
        { type: 'erhaltungsschnitt', date: `${thisYear - 1}-03-02` },
        { type: 'ertrag', date: backdatedYieldDate(thisYear - 1), bonitur: 4, kg: 60 },
      ],
    },
    {
      label: '5',
      lat: 50.19878,
      lng: 8.95572,
      species: 'apfel',
      plantingYear: 1955,
      estimated: 1,
      stemForm: 'hochstamm',
      circCm: 192,
      vitality: 2,
      careState: 'pflegerueckstand',
      habitat: ['totholz', 'spalten'],
      notes: 'Später, dunkelroter Lagerapfel – Belegfrüchte im Herbst sammeln',
      grafts: [{ varietyId: null, workingName: 'Roter vom oberen Weg', status: 'unbestimmt' }],
      logs: [],
    },
    {
      label: '6',
      lat: 50.19879,
      lng: 8.95621,
      species: 'birne',
      plantingYear: 1962,
      estimated: 1,
      stemForm: 'hochstamm',
      circCm: 184,
      vitality: 1,
      careState: 'gepflegt',
      grafts: [{ varietyId: gellerts, status: 'gesichert' }],
      logs: [
        { type: 'altbaumpflege', date: `${thisYear - 2}-02-14` },
        { type: 'ertrag', date: backdatedYieldDate(thisYear - 1), bonitur: 5, kg: 130 },
      ],
    },
    {
      label: '7',
      lat: 50.19854,
      lng: 8.95541,
      species: 'zwetschge',
      plantingYear: 2004,
      stemForm: 'halbstamm',
      circCm: 64,
      vitality: 1,
      careState: 'gepflegt',
      grafts: [{ varietyId: hauszwetschge, status: 'gesichert' }],
      logs: [{ type: 'sommerschnitt', date: `${thisYear - 1}-08-28` }],
    },
    {
      label: '8',
      lat: 50.19855,
      lng: 8.95598,
      species: 'apfel',
      plantingYear: thisYear - 3,
      stemForm: 'hochstamm',
      crownForm: 'oeschberg_palmer',
      circCm: 18,
      vitality: 1,
      careState: 'gepflegt',
      notes: 'Jungbaum mit Wühlmauskorb und Dreibock',
      grafts: [{ varietyId: bohnapfel, status: 'gesichert' }],
      logs: [
        { type: 'pflanzung', date: `${thisYear - 3}-11-12` },
        { type: 'wuehlmaus', date: `${thisYear - 1}-11-05` },
      ],
      taskDue: { type: 'erziehungsschnitt', due: today, notes: 'Leitäste formieren & Konkurrenztriebe entfernen' },
    },
  ];

  const usedShortIds = new Set<string>(
    (await db.getAllAsync<{ short_id: string }>('SELECT short_id FROM trees')).map((r) => r.short_id.toLowerCase()),
  );

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO meadows (id, name, notes, polygon, color, visibility, self_pick, created_at, updated_at, deleted_at, dirty, local_rev)
       VALUES (?, ?, ?, ?, '#AED581', 'null', 1, ?, ?, NULL, '*', 1)`,
      [
        meadowId,
        'Beispielwiese Südhang (Demo)',
        'Beispielbestand zum Ausprobieren von PomoKat – kann unter „Mehr“ jederzeit mit einem Tipp wieder entfernt werden.',
        JSON.stringify(DEMO_POLYGON),
        ts,
        ts,
      ],
    );

    for (const dt of demoTrees) {
      let sid = shortId();
      while (usedShortIds.has(sid)) sid = shortId();
      usedShortIds.add(sid);
      const treeId = uuid();

      await db.runAsync(
        `INSERT INTO trees (
          id, short_id, meadow_id, label, lat, lng, position_source,
          planting_year, planting_year_estimated, stem_form, crown_form,
          trunk_circumference_cm, vitality, care_state, habitat, damages, notes,
          species, tree_status, created_at, updated_at, deleted_at, dirty, local_rev
        ) VALUES (?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'lebend', ?, ?, NULL, '*', 1)`,
        [
          treeId,
          sid,
          meadowId,
          dt.label,
          dt.lat,
          dt.lng,
          dt.plantingYear,
          dt.estimated ?? 0,
          dt.stemForm,
          dt.crownForm ?? null,
          dt.circCm ?? null,
          dt.vitality ?? null,
          dt.careState ?? null,
          dt.habitat ? JSON.stringify(dt.habitat) : null,
          dt.damages ? JSON.stringify(dt.damages) : null,
          dt.notes ?? null,
          dt.species,
          ts,
          ts,
        ],
      );

      for (const [idx, g] of dt.grafts.entries()) {
        const graftId = uuid();
        const detDate = `${thisYear - 1}-09-20`;
        await db.runAsync(
          `INSERT INTO grafts (
            id, tree_id, variety_id, working_name, graft_year, crown_section,
            status, determined_at, determined_by, determination_notes, is_main,
            created_at, updated_at, deleted_at, dirty, local_rev
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, '*', 1)`,
          [
            graftId,
            treeId,
            g.varietyId,
            g.workingName ?? null,
            g.graftYear ?? null,
            g.crownSection ?? null,
            g.status,
            g.status !== 'unbestimmt' ? detDate : null,
            g.determinedBy ?? null,
            g.notes ?? null,
            idx === 0 ? 1 : 0,
            ts,
            ts,
          ],
        );

        if (g.status !== 'unbestimmt') {
          await db.runAsync(
            `INSERT INTO determinations (
              id, tree_id, graft_id, date, determined_by, status, variety_id, notes,
              created_at, updated_at, deleted_at, dirty, local_rev
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, '*', 1)`,
            [uuid(), treeId, graftId, detDate, g.determinedBy ?? null, g.status, g.varietyId, g.notes ?? null, ts, ts],
          );
        }
      }

      for (const l of dt.logs) {
        await db.runAsync(
          `INSERT INTO logs (
            id, tree_id, type, date, bonitur, kg, notes, created_at, updated_at, deleted_at, dirty, local_rev
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, '*', 1)`,
          [uuid(), treeId, l.type, l.date, l.bonitur ?? null, l.kg ?? null, l.notes ?? null, ts, ts],
        );
      }

      if (dt.taskDue) {
        await db.runAsync(
          `INSERT INTO tasks (
            id, tree_id, type, due, notes, created_at, updated_at, deleted_at, dirty, local_rev
          ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, '*', 1)`,
          [uuid(), treeId, dt.taskDue.type, dt.taskDue.due, dt.taskDue.notes, ts, ts],
        );
      }
    }
  });

  const bounds = boundsFromPoints(DEMO_POLYGON, 35);
  await setSetting('demoMeadowId', meadowId, true);
  await setSetting('onboardingDone', true, true);
  if (bounds) {
    await setSetting(
      'lastMapView',
      JSON.stringify({
        lat: (bounds.north + bounds.south) / 2,
        lng: (bounds.east + bounds.west) / 2,
        zoom: 18.5,
        bounds,
      }),
      true,
    );
  }
  notifyChange();
  return { meadowId, polygon: DEMO_POLYGON };
}

/** Entfernt die Beispielwiese samt allen zugehörigen Demo-Bäumen, Einträgen und Aufgaben. */
export async function removeDemoMeadow(): Promise<boolean> {
  const s = await getSettings();
  const meadowId = s.demoMeadowId;
  if (!meadowId) return false;

  const db = await getDb();
  const synced = await db.getFirstAsync<{ server_seq: number | null }>('SELECT server_seq FROM meadows WHERE id = ?', [meadowId]);
  const ts = new Date().toISOString();

  await db.execAsync('PRAGMA foreign_keys = OFF');
  try {
    await db.withTransactionAsync(async () => {
      const treeIds = (await db.getAllAsync<{ id: string }>('SELECT id FROM trees WHERE meadow_id = ?', [meadowId])).map((r) => r.id);
      if (synced?.server_seq != null) {
        // Bereits mit Cloud synchronisiert → reguläres Soft-Delete
        for (const tid of treeIds) {
          for (const tbl of ['tasks', 'photos', 'logs', 'determinations', 'grafts'] as const) {
            await db.runAsync(`UPDATE ${tbl} SET deleted_at = ?, updated_at = ?, dirty = '*', local_rev = local_rev + 1 WHERE tree_id = ?`, [ts, ts, tid]);
          }
          await db.runAsync(`UPDATE trees SET deleted_at = ?, updated_at = ?, dirty = '*', local_rev = local_rev + 1 WHERE id = ?`, [ts, ts, tid]);
        }
        await db.runAsync(`UPDATE tasks SET deleted_at = ?, updated_at = ?, dirty = '*', local_rev = local_rev + 1 WHERE meadow_id = ?`, [ts, ts, meadowId]);
        await db.runAsync(`UPDATE meadows SET deleted_at = ?, updated_at = ?, dirty = '*', local_rev = local_rev + 1 WHERE id = ?`, [ts, ts, meadowId]);
      } else {
        // Rein lokal → spurlos entfernen
        for (const tid of treeIds) {
          for (const tbl of ['tasks', 'photos', 'logs', 'determinations', 'grafts'] as const) {
            await db.runAsync(`DELETE FROM ${tbl} WHERE tree_id = ?`, [tid]);
          }
          await db.runAsync(`DELETE FROM trees WHERE id = ?`, [tid]);
        }
        await db.runAsync(`DELETE FROM tasks WHERE meadow_id = ?`, [meadowId]);
        await db.runAsync(`DELETE FROM meadows WHERE id = ?`, [meadowId]);
      }
    });
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON');
  }

  await setSetting('demoMeadowId', '', true);
  notifyChange();
  return true;
}
