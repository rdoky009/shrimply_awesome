import { describe, expect, it } from 'vitest';
import { clampShrimpFoodLevel, getShrimpFoodPresentation } from './shrimpFood';

describe('shrimpFood helpers', () => {
  it('clamps food levels to [0, 100]', () => {
    expect(clampShrimpFoodLevel(-15)).toBe(0);
    expect(clampShrimpFoodLevel(62.5)).toBe(62.5);
    expect(clampShrimpFoodLevel(140)).toBe(100);
  });

  it('returns consistent status and color across Hungry, Satisfied, and Full bands', () => {
    expect(getShrimpFoodPresentation(0)).toEqual({ status: 'Hungry', color: '#D4A373' });
    expect(getShrimpFoodPresentation(39.9)).toEqual({ status: 'Hungry', color: '#D4A373' });
    expect(getShrimpFoodPresentation(40)).toEqual({ status: 'Satisfied', color: '#84A98C' });
    expect(getShrimpFoodPresentation(84.9)).toEqual({ status: 'Satisfied', color: '#84A98C' });
    expect(getShrimpFoodPresentation(85)).toEqual({ status: 'Full', color: '#52796F' });
    expect(getShrimpFoodPresentation(100)).toEqual({ status: 'Full', color: '#52796F' });
  });
});
