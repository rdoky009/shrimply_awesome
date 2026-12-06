import { describe, expect, it } from 'vitest';
import { APP_NAME, clamp } from './index.js';

describe('shared smoke test', () => {
  it('exports app name', () => {
    expect(APP_NAME).toBe('Shrimply Awesome');
  });

  it('clamps values within bounds', () => {
    expect(clamp(50, 0, 100)).toBe(50);
    expect(clamp(-10, 0, 100)).toBe(0);
    expect(clamp(120, 0, 100)).toBe(100);
  });
});
