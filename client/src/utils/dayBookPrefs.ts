export const DAY_BOOK_COLLAPSED_KEY = 'shrimply.daybook.collapsed';
export const DAY_BOOK_INSPECTED_KEY = 'shrimply.daybook.inspectedTankIds';

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadDayBookCollapsed(): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    return storage.getItem(DAY_BOOK_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveDayBookCollapsed(collapsed: boolean): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(DAY_BOOK_COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // Ignore unavailable/quota-exceeded storage; collapse preference is non-critical.
  }
}

export function loadInspectedTankIds(): string[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(DAY_BOOK_INSPECTED_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => typeof value === 'string');
  } catch {
    return [];
  }
}

export function saveInspectedTankIds(tankIds: readonly string[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(DAY_BOOK_INSPECTED_KEY, JSON.stringify(tankIds));
  } catch {
    // Ignore unavailable/quota-exceeded storage; first-inspection hint is non-critical.
  }
}
