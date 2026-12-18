import { describe, expect, it } from 'vitest';
import { TOUR_STEPS } from './tourSteps';

describe('tourSteps', () => {
  it('defines five unique steps with data-tour targets', () => {
    expect(TOUR_STEPS).toHaveLength(5);
    expect(new Set(TOUR_STEPS.map((step) => step.id)).size).toBe(5);
    expect(new Set(TOUR_STEPS.map((step) => step.target)).size).toBe(5);

    for (const step of TOUR_STEPS) {
      expect(step.target).toMatch(/^\[data-tour="[a-z-]+"\]$/);
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.body.length).toBeGreaterThan(0);
    }
  });
});
