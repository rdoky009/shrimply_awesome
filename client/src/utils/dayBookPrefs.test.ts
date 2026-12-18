import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DAY_BOOK_COLLAPSED_KEY,
  DAY_BOOK_INSPECTED_KEY,
  loadDayBookCollapsed,
  loadInspectedTankIds,
  saveDayBookCollapsed,
  saveInspectedTankIds,
} from './dayBookPrefs';

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('dayBookPrefs', () => {
  it('falls back safely when window/localStorage are unavailable', () => {
    expect(loadDayBookCollapsed()).toBe(false);
    expect(loadInspectedTankIds()).toEqual([]);
    expect(() => saveDayBookCollapsed(true)).not.toThrow();
    expect(() => saveInspectedTankIds(['t1'])).not.toThrow();
  });

  it('round-trips collapsed flag and inspected tank ids', () => {
    const storage = makeMemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });

    saveDayBookCollapsed(true);
    expect(storage.map.get(DAY_BOOK_COLLAPSED_KEY)).toBe('1');
    expect(loadDayBookCollapsed()).toBe(true);

    saveDayBookCollapsed(false);
    expect(storage.map.get(DAY_BOOK_COLLAPSED_KEY)).toBe('0');
    expect(loadDayBookCollapsed()).toBe(false);

    saveInspectedTankIds(['t1', 't2']);
    expect(storage.map.get(DAY_BOOK_INSPECTED_KEY)).toBe('["t1","t2"]');
    expect(loadInspectedTankIds()).toEqual(['t1', 't2']);
  });

  it('ignores corrupt stored values', () => {
    const storage = makeMemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });

    storage.setItem(DAY_BOOK_INSPECTED_KEY, '{not-json');
    expect(loadInspectedTankIds()).toEqual([]);

    storage.setItem(DAY_BOOK_INSPECTED_KEY, JSON.stringify(['t1', 3, null, 't2']));
    expect(loadInspectedTankIds()).toEqual(['t1', 't2']);
  });
});
