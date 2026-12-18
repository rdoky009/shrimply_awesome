import {
  DEFAULT_VESSEL_BOUNDS,
  getConsumableDef,
  getEquipmentDef,
  getSubstrateDef,
  getVesselDef,
} from '../catalog/index.js';
import type { InstalledEquipment, TankState } from '../types/index.js';
import { computeSpecificGravity, getThermostatRange, resolveThermostatTarget } from './chemistry.js';
import { cloneTankState } from './clone.js';
import {
  NITRIFIER_STALL_THRESHOLD,
  TDS_PEN_MAX_PPM,
  clamp,
  roundTo,
} from './constants.js';
import { getFilterBioCapacity, isTankCycled } from './nitrogen.js';

export function applyTestWater(
  tank: TankState,
  kitType: 'master' | 'gh_kh',
  nowIso: string,
): TankState {
  const next = cloneTankState(tank);
  const c = next.chemistry;
  if (kitType === 'master') {
    next.lastTestedReadings.ammonia = { value: roundTo(c.ammonia, 3), testedAt: nowIso };
    next.lastTestedReadings.nitrite = { value: roundTo(c.nitrite, 3), testedAt: nowIso };
    next.lastTestedReadings.nitrate = { value: roundTo(c.nitrate, 1), testedAt: nowIso };
    next.lastTestedReadings.ph = { value: roundTo(c.ph, 2), testedAt: nowIso };
  } else {
    next.lastTestedReadings.gh = { value: roundTo(c.gh, 1), testedAt: nowIso };
    next.lastTestedReadings.kh = { value: roundTo(c.kh, 1), testedAt: nowIso };
  }
  return next;
}

export function applyCheckTds(tank: TankState, nowIso: string): TankState {
  const next = cloneTankState(tank);
  const rawTds = Math.round(next.chemistry.tds);
  const overRange = rawTds > TDS_PEN_MAX_PPM;
  next.lastTestedReadings.tds = {
    // Mask exact brackish salinity behind over-range sentinel (> 999 ppm — Use Refractometer)
    value: overRange ? TDS_PEN_MAX_PPM + 1 : rawTds,
    overRange,
    testedAt: nowIso,
  };
  return next;
}

export function applyCheckSalinity(tank: TankState, nowIso: string): TankState {
  const next = cloneTankState(tank);
  next.lastTestedReadings.salinity = {
    value: computeSpecificGravity(next.chemistry.tds),
    testedAt: nowIso,
  };
  return next;
}

export function applyDoseAmmonia(tank: TankState): { tank: TankState; stalled: boolean } {
  const next = cloneTankState(tank);
  next.chemistry.ammonia = clamp(next.chemistry.ammonia + 2.0, 0, 8);
  next.chemistry.isCycled = isTankCycled(next);
  return { tank: next, stalled: next.chemistry.ammonia > NITRIFIER_STALL_THRESHOLD };
}

/**
 * Bottled bacterial starters are ~50% less effective in acidic, tannin-rich aquasoil tanks (pH < 6.3).
 */
export function applyDoseBacteria(tank: TankState): {
  tank: TankState;
  reducedInAcidicSoil: boolean;
} {
  const next = cloneTankState(tank);
  const bioCap = getFilterBioCapacity(next);
  const reduced = next.chemistry.ph < 6.3;
  const mult = reduced ? 0.5 : 1.0;
  next.chemistry.aobColony = clamp(
    next.chemistry.aobColony + Math.round(20 * mult),
    0,
    bioCap,
  );
  next.chemistry.nobColony = clamp(
    next.chemistry.nobColony + Math.round(15 * mult),
    0,
    bioCap,
  );
  next.chemistry.isCycled = isTankCycled(next);
  return { tank: next, reducedInAcidicSoil: reduced };
}

export function applyFeedPellet(
  tank: TankState,
  params: {
    foodItemId: string;
    pelletId: string;
    nowIso: string;
    x?: number;
    y?: number;
  },
): { tank: TankState; ok: boolean } {
  const foodDef = getConsumableDef(params.foodItemId);
  if (!foodDef || foodDef.category !== 'food') return { tank, ok: false };

  const next = cloneTankState(tank);

  if (foodDef.isPowderFeed) {
    next.chemistry.biofilm = clamp(
      next.chemistry.biofilm + (foodDef.biofilmBoost ?? 18),
      0,
      100,
    );
    for (const s of next.shrimp) {
      if (s.status !== 'dead') {
        s.foodLevel = clamp(s.foodLevel + (foodDef.foodNutrition ?? 12), 0, 100);
      }
    }
    return { tank: next, ok: true };
  }

  const vessel = getVesselDef(next.vesselId);
  const bounds = vessel?.bounds ?? DEFAULT_VESSEL_BOUNDS;
  const hasDish = next.equipment.some((e) => e.slot === 'feeding_dish');
  const dishCenterX = bounds.x + bounds.width * 0.5;
  const clickX = clamp(
    params.x ?? dishCenterX,
    bounds.x + 12,
    bounds.x + bounds.width - 12,
  );
  const clickY = clamp(
    params.y ?? bounds.substrateY - 2,
    bounds.y + 8,
    bounds.substrateY,
  );
  // Glass Feeding Dish occupies a 16×5 px footprint centered on the substrate.
  const inDish =
    hasDish &&
    Math.abs(clickX - dishCenterX) <= 12 &&
    clickY >= bounds.substrateY - 16;
  const px = inDish ? dishCenterX : clickX;
  // Pellets sink to the substrate/dish rather than staying suspended mid-water.
  const py = bounds.substrateY - 2;

  next.pellets.push({
    id: params.pelletId,
    foodItemId: foodDef.itemId,
    inFeedingDish: inDish,
    x: Math.round(px),
    y: Math.round(py),
    bitesRemaining: 3,
    spawnedAt: params.nowIso,
    lastEatenByShrimpId: null,
  });
  return { tank: next, ok: true };
}

export function applyEatPellet(
  tank: TankState,
  pelletId: string,
  shrimpId: string,
): { tank: TankState; ok: boolean } {
  const idx = tank.pellets.findIndex((p) => p.id === pelletId);
  const shrimpIdx = tank.shrimp.findIndex((s) => s.id === shrimpId && s.status !== 'dead');
  if (idx === -1 || shrimpIdx === -1) return { tank, ok: false };

  const next = cloneTankState(tank);
  const pellet = next.pellets[idx]!;
  const shrimp = next.shrimp[shrimpIdx]!;
  const foodDef = getConsumableDef(pellet.foodItemId);
  shrimp.foodLevel = clamp(shrimp.foodLevel + (foodDef?.foodNutrition ?? 24), 0, 100);
  pellet.bitesRemaining -= 1;
  pellet.lastEatenByShrimpId = shrimp.id;
  if (pellet.bitesRemaining <= 0) {
    next.pellets.splice(idx, 1);
  }
  return { tank: next, ok: true };
}

export function applyScrapeAlgae(tank: TankState, amount?: number): TankState {
  const next = cloneTankState(tank);
  const amt = clamp(amount ?? 18, 2, 40);
  next.chemistry.algaeLevel = clamp(next.chemistry.algaeLevel - amt, 0, 100);
  next.chemistry.waterClarity = clamp(next.chemistry.waterClarity + amt * 0.15, 0, 100);
  return next;
}

/**
 * Full substrate tear-down & reset: replaces bed, restarts soil leach window for active soil,
 * disturbs ~35% of biofilter colonies, and stresses any living residents (+20 stress).
 */
export function applyResetSubstrate(
  tank: TankState,
  substrateId: string,
): { tank: TankState; ok: boolean } {
  const sub = getSubstrateDef(substrateId);
  if (!sub) return { tank, ok: false };
  const next = cloneTankState(tank);
  const bioCap = getFilterBioCapacity(next);
  next.substrateId = sub.substrateId;
  next.chemistry.soilBuffering = sub.type === 'active' ? 100 : 0;
  next.chemistry.soilLeachHours = sub.type === 'active' ? sub.leachHours : 0;
  next.chemistry.aobColony = clamp(next.chemistry.aobColony * 0.65, 2, bioCap);
  next.chemistry.nobColony = clamp(next.chemistry.nobColony * 0.65, 2, bioCap);
  next.chemistry.isCycled = isTankCycled(next);
  for (const s of next.shrimp) {
    if (s.status !== 'dead') {
      s.stress = clamp(s.stress + 20, 0, 100);
    }
  }
  return { tank: next, ok: true };
}

/**
 * Pro UGF Box Modular Hot-Swap: swaps out the spent soil box with a pre-cycled active soil
 * charge in minutes — zero ammonia leach, zero biofilter disturbance, zero colony stress!
 */
export function applyHotSwapUgf(
  tank: TankState,
  substrateId: string,
): { tank: TankState; ok: boolean } {
  const filter = tank.equipment.find((e) => e.slot === 'filter');
  const eqDef = filter ? getEquipmentDef(filter.itemId) : undefined;
  if (!eqDef?.enablesHotSwap) return { tank, ok: false };

  const sub = getSubstrateDef(substrateId);
  if (!sub || sub.type !== 'active') return { tank, ok: false };

  const next = cloneTankState(tank);
  next.substrateId = sub.substrateId;
  next.chemistry.soilBuffering = 100;
  next.chemistry.soilLeachHours = 0; // pre-cycled spare box -> zero ammonia leach spike!
  next.chemistry.isCycled = isTankCycled(next);
  return { tank: next, ok: true };
}

/**
 * Applies stress relief from Prime/dechlorinator conditioning during a tap water change.
 */
export function applyDechlorinatorRelief(tank: TankState): TankState {
  const next = cloneTankState(tank);
  const relief = getConsumableDef('chem_dechlorinator')?.stressReduction ?? 8;
  for (const s of next.shrimp) {
    if (s.status !== 'dead') {
      s.stress = clamp(s.stress - relief, 0, 100);
    }
  }
  return next;
}

/**
 * Installs (or swaps) a hardware item into its tank slot, clamping target temperature
 * to the equipment's specification and re-clamping biofilter colonies to filter capacity.
 */
export function applyInstallEquipment(
  tank: TankState,
  params: { id: string; itemId: string; targetTemp?: number; nowIso: string },
): { ok: true; tank: TankState; installed: InstalledEquipment } | { ok: false; error: string } {
  const eqDef = getEquipmentDef(params.itemId);
  if (!eqDef) return { ok: false, error: 'Unknown equipment item' };

  const next = cloneTankState(tank);
  const draft: InstalledEquipment = {
    id: params.id,
    slot: eqDef.slot,
    itemId: eqDef.itemId,
    targetTemp: null,
    installedAt: params.nowIso,
  };
  const targetTemp = eqDef.tempControl ? resolveThermostatTarget(draft, params.targetTemp) : null;
  const installed: InstalledEquipment = { ...draft, targetTemp };

  next.equipment = next.equipment.filter((e) => e.slot !== eqDef.slot);
  next.equipment.push(installed);

  if (eqDef.slot === 'filter') {
    const bioCap = getFilterBioCapacity(next);
    next.chemistry.aobColony = clamp(next.chemistry.aobColony, 0, bioCap);
    next.chemistry.nobColony = clamp(next.chemistry.nobColony, 0, bioCap);
    next.chemistry.isCycled = isTankCycled(next);
  }
  return { ok: true, tank: next, installed };
}

/**
 * Adjusts thermostat target temperature for an installed heater and/or chiller.
 * When both are installed and no explicit slot is specified, routes the setpoint to
 * whichever thermostat covers the requested temperature so heater and chiller don't fight.
 */
export function applySetTemp(
  tank: TankState,
  targetTemp: number,
  slot?: 'heater' | 'cooler',
): { ok: true; tank: TankState } | { ok: false; error: string } {
  const next = cloneTankState(tank);
  const heater = next.equipment.find((e) => e.slot === 'heater');
  const cooler = next.equipment.find(
    (e) => e.slot === 'cooler' && getEquipmentDef(e.itemId)?.tempControl,
  );

  if (!heater && !cooler) {
    return { ok: false, error: 'No adjustable heater or chiller installed' };
  }

  const clampFor = (eq: InstalledEquipment): number => resolveThermostatTarget(eq, targetTemp);

  if (slot === 'heater') {
    if (!heater) return { ok: false, error: 'No adjustable heater installed' };
    heater.targetTemp = clampFor(heater);
    return { ok: true, tank: next };
  }
  if (slot === 'cooler') {
    if (!cooler) return { ok: false, error: 'No adjustable chiller installed' };
    cooler.targetTemp = clampFor(cooler);
    return { ok: true, tank: next };
  }

  if (heater && cooler) {
    const hMin = getThermostatRange(heater).min;
    const cMax = getThermostatRange(cooler).max;
    if (targetTemp < hMin) {
      cooler.targetTemp = clampFor(cooler);
      heater.targetTemp = hMin;
    } else if (targetTemp > cMax) {
      heater.targetTemp = clampFor(heater);
      cooler.targetTemp = cMax;
    } else {
      heater.targetTemp = clampFor(heater);
      cooler.targetTemp = clampFor(cooler);
    }
    return { ok: true, tank: next };
  }

  if (heater) heater.targetTemp = clampFor(heater);
  if (cooler) cooler.targetTemp = clampFor(cooler);
  return { ok: true, tank: next };
}

/**
 * Adds a natural botanical (Catappa leaf, Alder cones, Cholla wood) with its catalog duration.
 */
export function applyAddBotanical(
  tank: TankState,
  params: { id: string; itemId: string; nowIso: string; nowMs: number },
): { ok: true; tank: TankState } | { ok: false; error: string } {
  const def = getConsumableDef(params.itemId);
  if (!def || def.category !== 'botanical') {
    return { ok: false, error: 'Invalid botanical item' };
  }
  const next = cloneTankState(tank);
  const days = def.durationDays ?? 7;
  const expiresAt = new Date(params.nowMs + days * 24 * 3_600_000).toISOString();
  next.botanicals.push({
    id: params.id,
    itemId: def.itemId,
    addedAt: params.nowIso,
    expiresAt,
  });
  return { ok: true, tank: next };
}


