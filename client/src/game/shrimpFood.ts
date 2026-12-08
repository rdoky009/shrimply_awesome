import { SIM_CONFIG } from '@shrimply/shared';

export type ShrimpFoodStatus = 'Full' | 'Satisfied' | 'Hungry';

export interface ShrimpFoodPresentation {
  status: ShrimpFoodStatus;
  color: string;
}

const SHRIMP_FOOD_BANDS: ReadonlyArray<{ minLevel: number } & ShrimpFoodPresentation> = [
  { minLevel: SIM_CONFIG.SHRIMP_HUNGRY_THRESHOLD, status: 'Full', color: '#52796F' },
  { minLevel: SIM_CONFIG.FOOD_SWEET_MIN, status: 'Satisfied', color: '#84A98C' },
  { minLevel: -Infinity, status: 'Hungry', color: '#D4A373' },
];

export function clampShrimpFoodLevel(foodLevel: number): number {
  return Math.max(
    SIM_CONFIG.MIN_SHRIMP_FOOD_LEVEL,
    Math.min(SIM_CONFIG.MAX_SHRIMP_FOOD_LEVEL, foodLevel),
  );
}

export function getShrimpFoodPresentation(foodLevel: number): ShrimpFoodPresentation {
  const band =
    SHRIMP_FOOD_BANDS.find((entry) => foodLevel >= entry.minLevel) ??
    SHRIMP_FOOD_BANDS[SHRIMP_FOOD_BANDS.length - 1]!;
  return { status: band.status, color: band.color };
}
