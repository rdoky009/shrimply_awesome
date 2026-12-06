export const APP_NAME = 'Shrimply Awesome';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export * from './types.js';
export * from './catalog/index.js';
export * from './sim/index.js';
