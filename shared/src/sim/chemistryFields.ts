import type { TankChemistry } from '../types/index.js';
import { roundTo } from './constants.js';

type NumericChemistryKey = {
  [K in keyof TankChemistry]: TankChemistry[K] extends number ? K : never;
}[keyof TankChemistry];

const CHEMISTRY_ROUNDING: ReadonlyArray<readonly [NumericChemistryKey, number]> = [
  ['ammonia', 3],
  ['nitrite', 3],
  ['nitrate', 1],
  ['ph', 2],
  ['gh', 2],
  ['kh', 2],
  ['nonHardnessTds', 1],
  ['tds', 1],
  ['temperature', 1],
  ['waterVolumePct', 1],
  ['aobColony', 1],
  ['nobColony', 1],
  ['biofilterPhAffinity', 2],
  ['biofilm', 1],
  ['algaeLevel', 1],
  ['waterClarity', 1],
  ['soilBuffering', 1],
  ['soilLeachHours', 3],
  ['planariaLevel', 1],
];

export function roundTankChemistry(chemistry: TankChemistry): TankChemistry {
  for (const [key, decimals] of CHEMISTRY_ROUNDING) {
    chemistry[key] = roundTo(chemistry[key], decimals);
  }
  return chemistry;
}
