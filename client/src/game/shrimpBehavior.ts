export type ShrimpBehaviorMode =
  | 'roam'
  | 'graze'
  | 'rest'
  | 'zoom'
  | 'hide'
  | 'startle';

export interface ShrimpIdleBehaviorOptions {
  isShrimplet: boolean;
  isBerried: boolean;
  isPlanktonic: boolean;
}

export function chooseIdleBehavior(
  random: () => number,
  options: ShrimpIdleBehaviorOptions,
): 'roam' | 'graze' | 'rest' {
  if (options.isPlanktonic) return 'roam';
  const roll = random();
  if (options.isBerried) {
    return roll < 0.55 ? 'graze' : roll < 0.85 ? 'rest' : 'roam';
  }
  if (options.isShrimplet) {
    return roll < 0.55 ? 'graze' : roll < 0.75 ? 'rest' : 'roam';
  }
  return roll < 0.45 ? 'graze' : roll < 0.7 ? 'rest' : 'roam';
}

export interface StartleTargetInput {
  x: number;
  y: number;
  pointerX: number;
  pointerY: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  distance?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Computes a pixel-clamped dart-away target for a startled shrimp. */
export function computeStartleTarget(input: StartleTargetInput): { x: number; y: number } {
  const dx = input.x - input.pointerX;
  const dy = input.y - input.pointerY;
  const len = Math.hypot(dx, dy);
  const distance = input.distance ?? 22;
  let ux: number;
  let uy: number;
  if (len < 0.001) {
    const seed = Math.abs(input.pointerX * 13 + input.pointerY * 7);
    const angle = (seed % 628) / 100;
    ux = Math.cos(angle);
    uy = Math.sin(angle) * 0.5;
  } else {
    ux = dx / len;
    uy = (dy / len) * 0.55;
  }
  return {
    x: clamp(Math.round(input.x + ux * distance), input.minX, input.maxX),
    y: clamp(Math.round(input.y + uy * distance), input.minY, input.maxY),
  };
}
