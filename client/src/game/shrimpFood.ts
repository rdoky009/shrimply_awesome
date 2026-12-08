import { SIM_CONFIG } from '@shrimply/shared';

export type ShrimpFoodStatus = 'Full' | 'Satisfied' | 'Hungry';

export function getShrimpFoodStatus(foodLevel: number): ShrimpFoodStatus {
  if (foodLevel >= SIM_CONFIG.SHRIMP_HUNGRY_THRESHOLD) return 'Full';
  if (foodLevel >= SIM_CONFIG.FOOD_SWEET_MIN) return 'Satisfied';
  return 'Hungry';
}

export function getShrimpFoodColor(foodLevel: number): string {
  if (foodLevel >= SIM_CONFIG.SHRIMP_HUNGRY_THRESHOLD) return '#52796F';
  if (foodLevel >= SIM_CONFIG.FOOD_SWEET_MIN) return '#84A98C';
  return '#D4A373';
}
