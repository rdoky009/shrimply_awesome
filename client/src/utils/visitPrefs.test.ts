import { describe, expect, it } from 'vitest';
import {
  BRIEFING_LONG_ABSENCE_MS,
  BRIEFING_MIN_ABSENCE_MS,
  VISIT_STORAGE_PREFIX,
  loadLastSeenMs,
  loadVisitState,
  parseVisitState,
  saveLastSeenMs,
  visitStorageKey,
} from './visitPrefs';

function makeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('visitPrefs', () => {
  it('uses user-scoped versioned keys and thresholds', () => {
    expect(visitStorageKey('user-1')).toBe(`${VISIT_STORAGE_PREFIX}user-1`);
    expect(visitStorageKey('a/b c')).toBe(`${VISIT_STORAGE_PREFIX}a%2Fb%20c`);
    expect(BRIEFING_MIN_ABSENCE_MS).toBe(30 * 60_000);
    expect(BRIEFING_LONG_ABSENCE_MS).toBe(8 * 3_600_000);
  });

  it('parses valid state and falls back on corrupt or invalid timestamps', () => {
    const iso = '2026-01-01T12:00:00.000Z';
    expect(parseVisitState(JSON.stringify({ lastSeenAt: iso }))).toEqual({
      lastSeenAt: iso,
    });
    expect(parseVisitState(null)).toEqual({ lastSeenAt: null });
    expect(parseVisitState('{bad json')).toEqual({ lastSeenAt: null });
    expect(parseVisitState(JSON.stringify({ lastSeenAt: 'not-a-date' }))).toEqual({
      lastSeenAt: null,
    });
    expect(parseVisitState(JSON.stringify({ lastSeenAt: 123 }))).toEqual({
      lastSeenAt: null,
    });
  });

  it('loads and saves per-user last-seen timestamps', () => {
    const storage = makeStorage();
    const ms = Date.parse('2026-01-01T06:00:00.000Z');
    saveLastSeenMs('u1', ms, storage);
    saveLastSeenMs('u2', ms + 60_000, storage);
    expect(loadLastSeenMs('u1', storage)).toBe(ms);
    expect(loadLastSeenMs('u2', storage)).toBe(ms + 60_000);
    expect(loadVisitState('missing', storage)).toEqual({ lastSeenAt: null });
    expect(storage.map.get(visitStorageKey('u1'))).toContain('2026-01-01T06:00:00.000Z');
  });

  it('degrades safely when storage throws or is unavailable', () => {
    const throwing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadLastSeenMs('u1', throwing)).toBeNull();
    expect(() => saveLastSeenMs('u1', Date.now(), throwing)).not.toThrow();
    expect(loadLastSeenMs('u1', null)).toBeNull();
  });
});
