import { describe, expect, it } from 'vitest';

import { aggregateWork, notCutSince, participantsOf, yieldByYear } from '../src/stats';

describe('Auswertungen', () => {
  it('Ertrag je Jahr: max. Bonitur, Summe kg', () => {
    const y = yieldByYear([
      { type: 'ertrag', date: '2024-09-01', bonitur: 2, kg: 10 },
      { type: 'ertrag', date: '2024-10-01', bonitur: 4, kg: 5 },
      { type: 'ertrag', date: '2025-09-01', bonitur: 1, kg: null },
      { type: 'mistel', date: '2025-09-01', bonitur: null, kg: null },
    ]);
    expect(y).toEqual([
      { year: 2024, bonitur: 4, kg: 15 },
      { year: 2025, bonitur: 1, kg: null },
    ]);
  });
  it('> 3 Jahre ohne Schnitt', () => {
    const now = new Date('2026-12-01').getTime();
    expect(notCutSince(null, 3, now)).toBe(true);
    expect(notCutSince('2023-01-01', 3, now)).toBe(true);
    expect(notCutSince('2025-01-01', 3, now)).toBe(false);
  });
  it('Beteiligte aus Nutzer und Freitext', () => {
    expect(participantsOf({ user_name: 'Anna', author: 'Anna, Bernd und Carla' })).toEqual(['Anna', 'Bernd', 'Carla']);
  });
  it('Stunden pro Person und Fläche', () => {
    const rows = aggregateWork([
      { tree_id: 'a', meadow_name: 'Wiese 1', duration_min: 60, author: 'Anna, Bernd', user_name: null },
      { tree_id: 'b', meadow_name: 'Wiese 1', duration_min: 60, author: null, user_name: 'Anna' },
    ]);
    expect(rows).toEqual([
      { person: 'Anna', meadow: 'Wiese 1', minutes: 90, trees: 2, entries: 2 },
      { person: 'Bernd', meadow: 'Wiese 1', minutes: 30, trees: 1, entries: 1 },
    ]);
  });
});
