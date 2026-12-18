export const FIRST_DAY_TASKS = [
  {
    id: 'test-water',
    title: 'Run a water test',
    detail: 'Open the Water Test Kit and run any test to reveal exact water readings.',
  },
  {
    id: 'feed',
    title: 'Feed your shrimp',
    detail: 'Select Feed in the tool dock, then click inside the tank to drop food.',
  },
  {
    id: 'inspect',
    title: 'Inspect a shrimp',
    detail:
      'Select Net and click a shrimp (or pick one from the roster) to open its Grading Cup.',
  },
  {
    id: 'day-book',
    title: 'Follow a Day Book step',
    detail: "Press a suggested action button in the Breeder's Day Book.",
  },
] as const;

export type FirstDayTaskId = (typeof FIRST_DAY_TASKS)[number]['id'];

export const FIRST_DAY_TASK_IDS: readonly FirstDayTaskId[] = FIRST_DAY_TASKS.map(
  (task) => task.id,
);

export function isFirstDayTaskId(value: string): value is FirstDayTaskId {
  return (FIRST_DAY_TASK_IDS as readonly string[]).includes(value);
}

export function isFirstDayComplete(completedTaskIds: readonly FirstDayTaskId[]): boolean {
  return FIRST_DAY_TASK_IDS.every((id) => completedTaskIds.includes(id));
}
