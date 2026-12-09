import { describe, expect, it } from 'vitest';

import { aggregateWork, backdatedYieldDate, notCutSince, participantsOf, splitMinutes, totalWorkMinutes, yieldByYear } from '../src/stats';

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
  it('Beteiligte ohne Rücksicht auf Groß-/Kleinschreibung, erste Schreibweise gewinnt', () => {
    expect(participantsOf({ user_name: 'Jörg', author: 'jörg, Anna;  anna ' })).toEqual(['Jörg', 'Anna']);
  });
  it('Gleiche Person in verschiedener Schreibweise ergibt eine Zeile', () => {
    const rows = aggregateWork([
      { tree_id: 'a', meadow_name: 'W', duration_min: 30, author: 'jörg', user_name: null },
      { tree_id: 'b', meadow_name: 'W', duration_min: 30, author: 'Jörg', user_name: null },
    ]);
    expect(rows).toEqual([{ person: 'jörg', meadow: 'W', minutes: 60, trees: 2, entries: 2 }]);
  });
  it('Minuten bleiben ungerundet, Summen stimmen', () => {
    const logs = [
      { tree_id: 'a', meadow_name: 'W', duration_min: 10, author: 'A, B, C', user_name: null },
      { tree_id: 'b', meadow_name: 'W', duration_min: 10, author: 'A, B, C', user_name: null },
    ];
    const rows = aggregateWork(logs);
    const sum = rows.reduce((s, r) => s + r.minutes, 0);
    expect(sum).toBeCloseTo(20, 10);
    expect(totalWorkMinutes(logs)).toBe(20);
    expect(rows[0].minutes).toBeCloseTo(20 / 3, 10);
  });
});

describe('Stunden verteilen (Sammel-Einsatz)', () => {
  it('verteilt den Rest, ohne Minuten zu verlieren oder zu erfinden', () => {
    expect(splitMinutes(180, 7)).toEqual([26, 26, 26, 26, 26, 25, 25]);
    expect(splitMinutes(180, 7).reduce((a, b) => a + b, 0)).toBe(180);
  });
  it('weniger Minuten als Bäume: nur die ersten bekommen je 1 min', () => {
    const r = splitMinutes(60, 150);
    expect(r.filter((m) => m === 1)).toHaveLength(60);
    expect(r.slice(60).every((m) => m === 0)).toBe(true);
    expect(splitMinutes(30, 100).reduce((a, b) => a + b, 0)).toBe(30);
  });
  it('Randfälle', () => {
    expect(splitMinutes(90, 1)).toEqual([90]);
    expect(splitMinutes(10, 0)).toEqual([]);
    expect(splitMinutes(0.5 * 60, 2)).toEqual([15, 15]);
  });
  it('Datum nachgetragener Vorjahreserträge ist einheitlich', () => {
    expect(backdatedYieldDate(2024)).toBe('2024-10-01');
  });
});
