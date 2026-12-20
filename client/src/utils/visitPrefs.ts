export const VISIT_STORAGE_PREFIX = 'shrimply.visit.v1.';
export const BRIEFING_MIN_ABSENCE_MS = 30 * 60_000;
export const BRIEFING_LONG_ABSENCE_MS = 8 * 3_600_000;

export interface VisitState {
  lastSeenAt: string | null;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createDefaultVisitState(): VisitState {
  return { lastSeenAt: null };
}

export function visitStorageKey(userId: string): string {
  return `${VISIT_STORAGE_PREFIX}${encodeURIComponent(userId)}`;
}

export function parseVisitState(raw: string | null): VisitState {
  if (!raw) return createDefaultVisitState();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return createDefaultVisitState();
    const record = parsed as Record<string, unknown>;
    const lastSeenAt = record.lastSeenAt;
    if (typeof lastSeenAt !== 'string' || Number.isNaN(Date.parse(lastSeenAt))) {
      return createDefaultVisitState();
    }
    return { lastSeenAt: new Date(Date.parse(lastSeenAt)).toISOString() };
  } catch {
    return createDefaultVisitState();
  }
}

export function loadVisitState(
  userId: string,
  storage?: StorageLike | null,
): VisitState {
  const store = resolveStorage(storage);
  if (!store) return createDefaultVisitState();
  try {
    return parseVisitState(store.getItem(visitStorageKey(userId)));
  } catch {
    return createDefaultVisitState();
  }
}

export function saveVisitState(
  userId: string,
  state: VisitState,
  storage?: StorageLike | null,
): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.setItem(visitStorageKey(userId), JSON.stringify(state));
  } catch {
    // Ignore unavailable storage (private mode / quota); absence tracking stays in-memory.
  }
}

export function loadLastSeenMs(
  userId: string,
  storage?: StorageLike | null,
): number | null {
  const state = loadVisitState(userId, storage);
  if (!state.lastSeenAt) return null;
  const ms = Date.parse(state.lastSeenAt);
  return Number.isNaN(ms) ? null : ms;
}

export function saveLastSeenMs(
  userId: string,
  lastSeenMs: number,
  storage?: StorageLike | null,
): void {
  if (!Number.isFinite(lastSeenMs)) return;
  saveVisitState(
    userId,
    { lastSeenAt: new Date(lastSeenMs).toISOString() },
    storage,
  );
}
