import {
  FIRST_DAY_TASK_IDS,
  isFirstDayTaskId,
  type FirstDayTaskId,
} from './firstDayChecklist';

export const ONBOARDING_STORAGE_PREFIX = 'shrimply.onboarding.v1.';

export type OnboardingStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface FirstDayState {
  completedTaskIds: FirstDayTaskId[];
  checklistHidden: boolean;
}

export interface OnboardingState {
  welcomeSeen: boolean;
  tourCompleted: boolean;
  firstDay: FirstDayState;
}

export function createDefaultOnboardingState(): OnboardingState {
  return {
    welcomeSeen: false,
    tourCompleted: false,
    firstDay: {
      completedTaskIds: [],
      checklistHidden: false,
    },
  };
}

function getStorage(): OnboardingStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function onboardingStorageKey(userId: string): string {
  return `${ONBOARDING_STORAGE_PREFIX}${encodeURIComponent(userId)}`;
}

export function parseOnboardingState(raw: string | null): OnboardingState {
  const fallback = createDefaultOnboardingState();
  if (!raw) return fallback;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;

    const record = parsed as Record<string, unknown>;
    const firstDayRecord =
      record.firstDay && typeof record.firstDay === 'object' && !Array.isArray(record.firstDay)
        ? (record.firstDay as Record<string, unknown>)
        : {};
    const rawCompleted = Array.isArray(firstDayRecord.completedTaskIds)
      ? firstDayRecord.completedTaskIds
      : [];
    const completedTaskIds = FIRST_DAY_TASK_IDS.filter((id) =>
      rawCompleted.some((value) => value === id),
    );

    return {
      welcomeSeen: record.welcomeSeen === true,
      tourCompleted: record.tourCompleted === true,
      firstDay: {
        completedTaskIds,
        checklistHidden: firstDayRecord.checklistHidden === true,
      },
    };
  } catch {
    return fallback;
  }
}

export function loadOnboardingState(
  userId: string,
  storage: OnboardingStorage | null = getStorage(),
): OnboardingState {
  if (!userId || !storage) return createDefaultOnboardingState();
  try {
    return parseOnboardingState(storage.getItem(onboardingStorageKey(userId)));
  } catch {
    return createDefaultOnboardingState();
  }
}

export function saveOnboardingState(
  userId: string,
  state: OnboardingState,
  storage: OnboardingStorage | null = getStorage(),
): void {
  if (!userId || !storage) return;
  try {
    storage.setItem(onboardingStorageKey(userId), JSON.stringify(state));
  } catch {
    // Onboarding progress is a convenience; ignore unavailable or full storage.
  }
}

export function markWelcomeSeen(state: OnboardingState): OnboardingState {
  if (state.welcomeSeen) return state;
  return { ...state, welcomeSeen: true };
}

export function markTourCompleted(state: OnboardingState): OnboardingState {
  if (state.tourCompleted) return state;
  return { ...state, tourCompleted: true };
}

export function completeFirstDayTask(
  state: OnboardingState,
  taskId: FirstDayTaskId,
): OnboardingState {
  if (!isFirstDayTaskId(taskId)) return state;
  if (state.firstDay.completedTaskIds.includes(taskId)) return state;
  return {
    ...state,
    firstDay: {
      ...state.firstDay,
      completedTaskIds: [...state.firstDay.completedTaskIds, taskId],
    },
  };
}

export function hideFirstDayChecklist(state: OnboardingState): OnboardingState {
  if (state.firstDay.checklistHidden) return state;
  return {
    ...state,
    firstDay: {
      ...state.firstDay,
      checklistHidden: true,
    },
  };
}
