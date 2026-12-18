import type { TankState } from '../types/index.js';

/**
 * Deep-clones a TankState so pure simulation transitions never mutate caller-owned state.
 */
export function cloneTankState(tank: TankState): TankState {
  return {
    ...tank,
    chemistry: { ...tank.chemistry },
    equipment: tank.equipment.map((e) => ({ ...e })),
    botanicals: tank.botanicals.map((b) => ({ ...b })),
    shrimp: tank.shrimp.map((s) => ({
      ...s,
      beeAlleles: s.beeAlleles
        ? ([...s.beeAlleles] as [typeof s.beeAlleles[0], typeof s.beeAlleles[1]])
        : null,
      tigerAlleles: s.tigerAlleles
        ? ([...s.tigerAlleles] as [typeof s.tigerAlleles[0], typeof s.tigerAlleles[1]])
        : null,
      eyeAlleles: s.eyeAlleles
        ? ([...s.eyeAlleles] as [typeof s.eyeAlleles[0], typeof s.eyeAlleles[1]])
        : null,
    })),
    pellets: tank.pellets.map((p) => ({ ...p })),
    exuviae: (tank.exuviae ?? []).map((e) => ({ ...e })),
    decor: tank.decor.map((d) => ({ ...d })),
    lastTestedReadings: { ...tank.lastTestedReadings },
  };
}
