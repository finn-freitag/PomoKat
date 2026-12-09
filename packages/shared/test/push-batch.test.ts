import { describe, expect, it } from 'vitest';

import { isRetryResult, MAX_PUSH, PARENT_UNKNOWN_MESSAGE, PUSH_BATCH_SIZE, PushBatchBuilder, SYNC_TABLES, type PushChange, type SyncTable } from '../src/sync';

const ch = (table: SyncTable, id: string, fields: Record<string, unknown> = {}): PushChange => ({ table, id, fields });

describe('Push-Pakete', () => {
  it('Paketgröße der App liegt unter dem Server-Limit', () => {
    expect(PUSH_BATCH_SIZE).toBeGreaterThan(0);
    expect(PUSH_BATCH_SIZE).toBeLessThanOrEqual(MAX_PUSH);
  });

  it('nimmt höchstens max Änderungen auf', () => {
    const b = new PushBatchBuilder({}, 3);
    expect(['a', 'b', 'c', 'd'].map((id) => b.offer(ch('meadows', id)))).toEqual(['added', 'added', 'added', 'full']);
    expect(b.changes).toHaveLength(3);
    expect(b.full).toBe(true);
  });

  it('stellt Kinder zurück, deren Baum noch nicht hochgeladen ist und nicht im Paket steht', () => {
    const pending = { trees: new Set(['t1', 't2']) };
    const b = new PushBatchBuilder(pending, 10);
    expect(b.offer(ch('trees', 't1'))).toBe('added');
    expect(b.offer(ch('grafts', 'g1', { tree_id: 't1' }))).toBe('added'); // Baum steht davor im Paket
    expect(b.offer(ch('grafts', 'g2', { tree_id: 't2' }))).toBe('deferred'); // Baum fehlt noch
    expect(b.offer(ch('logs', 'l1', { tree_id: 't3' }))).toBe('added'); // Baum schon auf dem Server
    expect(b.changes.map((c) => c.id)).toEqual(['t1', 'g1', 'l1']);
  });

  it('beachtet alle Referenzen (Fläche, Sorte, Sorte am Baum, Eintrag)', () => {
    const pending = { meadows: new Set(['m']), varieties: new Set(['v']), grafts: new Set(['g']), logs: new Set(['l']) };
    const b = new PushBatchBuilder(pending, 10);
    expect(b.offer(ch('trees', 't', { meadow_id: 'm' }))).toBe('deferred');
    expect(b.offer(ch('grafts', 'g2', { tree_id: 'x', variety_id: 'v' }))).toBe('deferred');
    expect(b.offer(ch('photos', 'p', { tree_id: 'x', graft_id: 'g' }))).toBe('deferred');
    expect(b.offer(ch('photos', 'p2', { tree_id: 'x', log_id: 'l' }))).toBe('deferred');
    // Referenz nicht mitgesendet (z. B. nur Notiz geändert) → keine Abhängigkeit
    expect(b.offer(ch('trees', 't2', { notes: 'x' }))).toBe('added');
    expect(b.offer(ch('meadows', 'm'))).toBe('added');
    expect(b.offer(ch('trees', 't', { meadow_id: 'm' }))).toBe('added');
  });

  it('überspringt Zeilen, die in diesem Lauf schon „retry“ bekamen, und doppelte', () => {
    const b = new PushBatchBuilder({}, 10, new Set(['logs:l1']));
    expect(b.offer(ch('logs', 'l1', { tree_id: 't' }))).toBe('skipped');
    expect(b.offer(ch('logs', 'l2', { tree_id: 't' }))).toBe('added');
    expect(b.offer(ch('logs', 'l2', { tree_id: 't' }))).toBe('skipped');
  });

  it('simulierter Sync: 450 Bäume mit früh erfassten Sorten gehen vollständig und in Eltern-Reihenfolge hoch', () => {
    // lokale Daten: 450 neue Bäume, je eine Sorte; die Sorte von Baum 430 wurde früh angelegt
    const trees = Array.from({ length: 450 }, (_, i) => `t${i}`);
    const grafts = trees.map((t, i) => ({ id: `g${i}`, tree_id: t }));
    grafts.unshift(grafts.splice(430, 1)[0]);
    const dirty = new Map<string, PushChange>([
      ...trees.map((t) => [`trees:${t}`, ch('trees', t)] as const),
      ...grafts.map((g) => [`grafts:${g.id}`, ch('grafts', g.id, { tree_id: g.tree_id })] as const),
    ]);
    const server = new Set<string>();
    let rounds = 0;
    while (dirty.size && rounds < 50) {
      rounds++;
      const pending = { trees: new Set([...dirty.keys()].filter((k) => k.startsWith('trees:')).map((k) => k.slice(6))) };
      const b = new PushBatchBuilder(pending, 400);
      for (const t of SYNC_TABLES) for (const [k, c] of dirty) if (k.startsWith(`${t}:`)) b.offer(c);
      expect(b.changes.length).toBeLessThanOrEqual(400);
      for (const c of b.changes) {
        // Server: Kind ohne bekannten Baum → retry (bleibt dirty)
        if (c.table === 'grafts' && !server.has(`trees:${c.fields.tree_id}`)) continue;
        server.add(`${c.table}:${c.id}`);
        dirty.delete(`${c.table}:${c.id}`);
      }
    }
    expect(dirty.size).toBe(0);
    expect(server.size).toBe(900);
    expect(rounds).toBeLessThanOrEqual(4);
  });
});

describe('retry', () => {
  it('erkennt retry und die Antwort älterer Server auf „Baum unbekannt“', () => {
    expect(isRetryResult({ status: 'retry' })).toBe(true);
    expect(isRetryResult({ status: 'invalid', message: PARENT_UNKNOWN_MESSAGE })).toBe(true);
    expect(isRetryResult({ status: 'invalid', message: 'name fehlt' })).toBe(false);
    expect(isRetryResult({ status: 'forbidden' })).toBe(false);
  });
});
