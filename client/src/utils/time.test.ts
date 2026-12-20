import { describe, expect, it } from 'vitest';
import { formatAwayDuration, formatElapsedAgo, isTestReadingStale } from './time';

const NOW_MS = Date.parse('2026-01-01T12:00:00.000Z');

function agoMs(ms: number): string {
  return new Date(NOW_MS - ms).toISOString();
}

describe('formatElapsedAgo', () => {
  it('formats elapsed time buckets', () => {
    expect(formatElapsedAgo(agoMs(30_000), NOW_MS)).toBe('just now');
    expect(formatElapsedAgo(agoMs(5 * 60_000), NOW_MS)).toBe('5m ago');
    expect(formatElapsedAgo(agoMs(3 * 3_600_000), NOW_MS)).toBe('3h ago');
    expect(formatElapsedAgo(agoMs(50 * 3_600_000), NOW_MS)).toBe('2d ago');
  });

  it('future and invalid timestamps are safe', () => {
    expect(formatElapsedAgo(agoMs(-60_000), NOW_MS)).toBe('just now');
    expect(formatElapsedAgo('not-a-date', NOW_MS)).toBe('unknown');
  });
});

describe('isTestReadingStale', () => {
  it('flags readings stale at 24h', () => {
    expect(isTestReadingStale(agoMs(23 * 3_600_000), NOW_MS)).toBe(false);
    expect(isTestReadingStale(agoMs(24 * 3_600_000), NOW_MS)).toBe(true);
    expect(isTestReadingStale('not-a-date', NOW_MS)).toBe(false);
  });
});

describe('formatAwayDuration', () => {
  it('formats minutes, hours and days compactly', () => {
    expect(formatAwayDuration(0)).toBe('0m');
    expect(formatAwayDuration(45 * 60_000)).toBe('45m');
    expect(formatAwayDuration(6 * 3_600_000)).toBe('6h');
    expect(formatAwayDuration(6 * 3_600_000 + 20 * 60_000)).toBe('6h 20m');
    expect(formatAwayDuration(2 * 24 * 3_600_000)).toBe('2d');
    expect(formatAwayDuration(2 * 24 * 3_600_000 + 3 * 3_600_000)).toBe('2d 3h');
    expect(formatAwayDuration(-5000)).toBe('0m');
  });
});
