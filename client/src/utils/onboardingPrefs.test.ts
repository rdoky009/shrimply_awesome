import { describe, expect, it } from 'vitest';
import type { OnboardingStorage } from './onboardingPrefs';
import {
  completeFirstDayTask,
  createDefaultOnboardingState,
  hideFirstDayChecklist,
  loadOnboardingState,
  markTourCompleted,
  markWelcomeSeen,
  onboardingStorageKey,
  parseOnboardingState,
  saveOnboardingState,
} from './onboardingPrefs';

function makeMemoryStorage() {
  const map = new Map<string, string>();
  const storage: OnboardingStorage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
  return { map, storage };
}

describe('onboardingPrefs', () => {
  it('creates default state and user-scoped keys', () => {
    expect(createDefaultOnboardingState()).toEqual({
      welcomeSeen: false,
      tourCompleted: false,
      firstDay: {
        completedTaskIds: [],
        checklistHidden: false,
      },
    });
    expect(onboardingStorageKey('user-1')).toBe('shrimply.onboarding.v1.user-1');
    expect(onboardingStorageKey('a/b c')).toBe('shrimply.onboarding.v1.a%2Fb%20c');
  });

  it('round-trips state per user without mutating prior objects', () => {
    const { map, storage } = makeMemoryStorage();
    const initial = createDefaultOnboardingState();
    const welcome = markWelcomeSeen(initial);
    const tested = completeFirstDayTask(welcome, 'test-water');
    const fed = completeFirstDayTask(tested, 'feed');
    const final = hideFirstDayChecklist(markTourCompleted(fed));

    expect(initial.welcomeSeen).toBe(false);
    expect(initial.firstDay.completedTaskIds).toEqual([]);
    expect(welcome).not.toBe(initial);
    expect(tested).not.toBe(welcome);
    expect(final).toEqual({
      welcomeSeen: true,
      tourCompleted: true,
      firstDay: {
        completedTaskIds: ['test-water', 'feed'],
        checklistHidden: true,
      },
    });

    saveOnboardingState('user-a', final, storage);
    expect(map.get('shrimply.onboarding.v1.user-a')).toBe(JSON.stringify(final));
    expect(loadOnboardingState('user-a', storage)).toEqual(final);
    expect(loadOnboardingState('user-b', storage)).toEqual(createDefaultOnboardingState());
  });

  it('treats repeated updates as no-ops', () => {
    const state = createDefaultOnboardingState();
    const seen = markWelcomeSeen(state);
    expect(seen).not.toBe(state);
    expect(markWelcomeSeen(seen)).toBe(seen);

    const done = completeFirstDayTask(state, 'feed');
    expect(completeFirstDayTask(done, 'feed')).toBe(done);

    const hidden = hideFirstDayChecklist(state);
    expect(hideFirstDayChecklist(hidden)).toBe(hidden);

    const toured = markTourCompleted(state);
    expect(markTourCompleted(toured)).toBe(toured);
  });

  it('falls back to defaults for corrupt or partial stored data', () => {
    const defaults = createDefaultOnboardingState();
    expect(parseOnboardingState(null)).toEqual(defaults);
    expect(parseOnboardingState('{not-json')).toEqual(defaults);
    expect(parseOnboardingState('null')).toEqual(defaults);
    expect(parseOnboardingState('[]')).toEqual(defaults);

    const parsed = parseOnboardingState(
      JSON.stringify({
        welcomeSeen: 'yes',
        tourCompleted: true,
        firstDay: {
          completedTaskIds: ['feed', 'bogus', 'feed', 42, 'day-book'],
          checklistHidden: 'nope',
        },
      }),
    );
    expect(parsed).toEqual({
      welcomeSeen: false,
      tourCompleted: true,
      firstDay: {
        completedTaskIds: ['feed', 'day-book'],
        checklistHidden: false,
      },
    });
  });

  it('safely handles unavailable or throwing storage and empty user ids', () => {
    const defaults = createDefaultOnboardingState();
    const throwingStorage: OnboardingStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };

    expect(loadOnboardingState('user-a', throwingStorage)).toEqual(defaults);
    expect(() => saveOnboardingState('user-a', defaults, throwingStorage)).not.toThrow();
    expect(loadOnboardingState('', throwingStorage)).toEqual(defaults);
    expect(() => saveOnboardingState('', defaults, throwingStorage)).not.toThrow();
    expect(loadOnboardingState('user-a', null)).toEqual(defaults);
    expect(() => saveOnboardingState('user-a', defaults, null)).not.toThrow();
  });
});
