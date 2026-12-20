import { describe, expect, it } from 'vitest';
import { chooseIdleBehavior, computeStartleTarget } from './shrimpBehavior';

describe('chooseIdleBehavior', () => {
  it('keeps planktonic larvae roaming and weights adult calm behavior', () => {
    expect(
      chooseIdleBehavior(() => 0.1, {
        isShrimplet: false,
        isBerried: false,
        isPlanktonic: true,
      }),
    ).toBe('roam');

    const adult = { isShrimplet: false, isBerried: false, isPlanktonic: false };
    expect(chooseIdleBehavior(() => 0.1, adult)).toBe('graze');
    expect(chooseIdleBehavior(() => 0.5, adult)).toBe('rest');
    expect(chooseIdleBehavior(() => 0.95, adult)).toBe('roam');
  });

  it('biases berried females and shrimplets toward grazing near cover', () => {
    expect(
      chooseIdleBehavior(() => 0.6, {
        isShrimplet: false,
        isBerried: true,
        isPlanktonic: false,
      }),
    ).toBe('rest');
    expect(
      chooseIdleBehavior(() => 0.5, {
        isShrimplet: true,
        isBerried: false,
        isPlanktonic: false,
      }),
    ).toBe('graze');
    expect(
      chooseIdleBehavior(() => 0.8, {
        isShrimplet: true,
        isBerried: false,
        isPlanktonic: false,
      }),
    ).toBe('roam');
  });
});

describe('computeStartleTarget', () => {
  it('darts away from the pointer and clamps within swim bounds', () => {
    const target = computeStartleTarget({
      x: 100,
      y: 80,
      pointerX: 90,
      pointerY: 80,
      minX: 20,
      maxX: 180,
      minY: 30,
      maxY: 110,
    });
    expect(target.x).toBe(122);
    expect(target.y).toBe(80);

    const clamped = computeStartleTarget({
      x: 175,
      y: 108,
      pointerX: 170,
      pointerY: 112,
      minX: 20,
      maxX: 180,
      minY: 30,
      maxY: 110,
    });
    expect(clamped.x).toBeLessThanOrEqual(180);
    expect(clamped.x).toBeGreaterThan(175);
    expect(clamped.y).toBeLessThanOrEqual(110);
    expect(clamped.y).toBeGreaterThanOrEqual(30);
  });

  it('handles an exact overlap without NaN', () => {
    const target = computeStartleTarget({
      x: 100,
      y: 80,
      pointerX: 100,
      pointerY: 80,
      minX: 20,
      maxX: 180,
      minY: 30,
      maxY: 110,
    });
    expect(Number.isFinite(target.x)).toBe(true);
    expect(Number.isFinite(target.y)).toBe(true);
    expect(target.x).toBeGreaterThanOrEqual(20);
    expect(target.x).toBeLessThanOrEqual(180);
  });
});
