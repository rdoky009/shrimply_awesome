import { describe, expect, it } from 'vitest';
import {
  FIRST_DAY_TASKS,
  FIRST_DAY_TASK_IDS,
  isFirstDayComplete,
  isFirstDayTaskId,
} from './firstDayChecklist';

describe('firstDayChecklist', () => {
  it('defines four unique tasks with titles and details', () => {
    expect(FIRST_DAY_TASK_IDS).toEqual(['test-water', 'feed', 'inspect', 'day-book']);
    expect(new Set(FIRST_DAY_TASK_IDS).size).toBe(4);

    for (const task of FIRST_DAY_TASKS) {
      expect(task.title.length).toBeGreaterThan(0);
      expect(task.detail.length).toBeGreaterThan(0);
    }
  });

  it('validates task ids', () => {
    expect(isFirstDayTaskId('test-water')).toBe(true);
    expect(isFirstDayTaskId('unknown-task')).toBe(false);
  });

  it('reports completion only when every task is complete', () => {
    expect(isFirstDayComplete([])).toBe(false);
    expect(isFirstDayComplete(['test-water', 'feed', 'inspect'])).toBe(false);
    expect(isFirstDayComplete(['test-water', 'feed', 'inspect', 'day-book'])).toBe(true);
  });
});
