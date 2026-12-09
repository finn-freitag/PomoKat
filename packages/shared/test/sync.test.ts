import { describe, expect, it } from 'vitest';

import { addDirty, mergeIncoming, parseDirty, serializeDirty } from '../src/sync';

describe('dirty-Felder', () => {
  it('sammelt geänderte Felder ohne updated_at', () => {
    let d = addDirty(null, ['label', 'updated_at']);
    d = addDirty(d, ['notes', 'label']);
    expect(d).toEqual(['label', 'notes']);
    expect(parseDirty(serializeDirty(d))).toEqual(['label', 'notes']);
  });
  it('* bleibt *', () => {
    expect(addDirty('*', ['label'])).toBe('*');
    expect(parseDirty('*')).toBe('*');
    expect(parseDirty(null)).toBeNull();
    expect(serializeDirty([])).toBeNull();
  });
});

describe('Pull-Merge (LWW pro Feld, Löschung gewinnt)', () => {
  const incoming = { id: 't1', label: '12', notes: 'Server', planting_year: 1950, updated_at: '2026-01-02', deleted_at: null, created_at: '2026-01-01' };

  it('neue Zeile wird eingefügt', () => {
    const r = mergeIncoming('trees', incoming, null);
    expect(r.action).toBe('insert');
    expect(r.fields.label).toBe('12');
  });
  it('gelöschte unbekannte Zeile wird übersprungen', () => {
    expect(mergeIncoming('trees', { ...incoming, deleted_at: 'x' }, null).action).toBe('skip');
  });
  it('lokal geänderte Felder bleiben erhalten', () => {
    const r = mergeIncoming('trees', incoming, { dirty: ['notes'] });
    expect(r.action).toBe('update');
    expect(r.fields).not.toHaveProperty('notes');
    expect(r.fields.label).toBe('12');
    expect(r.fields.planting_year).toBe(1950);
  });
  it('Server-Löschung gewinnt auch gegen lokale Änderungen', () => {
    const r = mergeIncoming('trees', { ...incoming, deleted_at: '2026-01-03' }, { dirty: ['notes'] });
    expect(r.action).toBe('delete');
  });
  it('lokal neue Zeile (*) behält alle Felder', () => {
    expect(mergeIncoming('trees', incoming, { dirty: '*' }).fields).toEqual({});
  });
  it('ignoriert Felder, die nicht zum Sync gehören', () => {
    const r = mergeIncoming('photos', { ...incoming, uri: 'file:///x', tree_id: 't', kind: 'frucht' }, { dirty: null });
    expect(r.fields).not.toHaveProperty('uri');
    expect(r.fields.kind).toBe('frucht');
  });
});
