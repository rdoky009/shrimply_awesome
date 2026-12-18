import { STALE_TEST_HOURS } from '@shrimply/shared';

export function formatElapsedAgo(iso: string, nowMs: number): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return 'unknown';
  const diffMs = Math.max(0, nowMs - parsed);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 2) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function isTestReadingStale(iso: string, nowMs: number): boolean {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return false;
  return nowMs - parsed >= STALE_TEST_HOURS * 3_600_000;
}
