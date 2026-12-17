import {
  DEFAULT_VESSEL_BOUNDS,
  getConsumableDef,
  getEquipmentDef,
  getSubstrateDef,
  getVesselDef,
} from '../catalog/index.js';
import type { InstalledEquipment, TankSnapshot, TankState } from '../types/index.js';
import { computeSpecificGravity } from './chemistry.js';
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
): void {
  const c = tank.chemistry;
  if (kitType === 'master') {
    tank.lastTestedReadings.ammonia = { value: roundTo(c.ammonia, 3), testedAt: nowIso };
    tank.lastTestedReadings.nitrite = { value: roundTo(c.nitrite, 3), testedAt: nowIso };
    tank.lastTestedReadings.nitrate = { value: roundTo(c.nitrate, 1), testedAt: nowIso };
    tank.lastTestedReadings.ph = { value: roundTo(c.ph, 2), testedAt: nowIso };
  } else {
    tank.lastTestedReadings.gh = { value: roundTo(c.gh, 1), testedAt: nowIso };
    tank.lastTestedReadings.kh = { value: roundTo(c.kh, 1), testedAt: nowIso };
  }
}

export function applyCheckTds(tank: TankState, nowIso: string): void {
  const rawTds = Math.round(tank.chemistry.tds);
  tank.lastTestedReadings.tds = {
    // Mask exact brackish salinity behind over-range sentinel (> 999 ppm — Use Refractometer)
    value: rawTds > TDS_PEN_MAX_PPM ? TDS_PEN_MAX_PPM + 1 : rawTds,
    testedAt: nowIso,
  };
}

export function applyCheckSalinity(tank: TankState, nowIso: string): void {
  tank.lastTestedReadings.salinity = {
    value: computeSpecificGravity(tank.chemistry.tds),
    testedAt: nowIso,
  };
}

export function applyDoseAmmonia(tank: TankState): { stalled: boolean } {
  tank.chemistry.ammonia = clamp(tank.chemistry.ammonia + 2.0, 0, 8);
  tank.chemistry.isCycled = isTankCycled(tank);
  return { stalled: tank.chemistry.ammonia > NITRIFIER_STALL_THRESHOLD };
}

/**
 * Bottled bacterial starters are ~50% less effective in acidic, tannin-rich aquasoil tanks (pH < 6.3).
 */
export function applyDoseBacteria(tank: TankState): { reducedInAcidicSoil: boolean } {
  const bioCap = getFilterBioCapacity(tank);
  const reduced = tank.chemistry.ph < 6.3;
  const mult = reduced ? 0.5 : 1.0;
  tank.chemistry.aobColony = clamp(tank.chemistry.aobColony + Math.round(20 * mult), 0, bioCap);
  tank.chemistry.nobColony = clamp(tank.chemistry.nobColony + Math.round(15 * mult), 0, bioCap);
  tank.chemistry.isCycled = isTankCycled(tank);
  return { reducedInAcidicSoil: reduced };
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
): boolean {
  const foodDef = getConsumableDef(params.foodItemId);
  if (!foodDef || foodDef.category !== 'food') return false;

  if (foodDef.itemId === 'food_bacter_ae') {
    tank.chemistry.biofilm = clamp(
      tank.chemistry.biofilm + (foodDef.biofilmBoost ?? 18),
      0,
      100,
    );
    for (const s of tank.shrimp) {
      if (s.status !== 'dead') {
        s.foodLevel = clamp(s.foodLevel + (foodDef.foodNutrition ?? 12), 0, 100);
      }
    }
    return true;
  }

  const vessel = getVesselDef(tank.vesselId);
  const bounds = vessel?.bounds ?? DEFAULT_VESSEL_BOUNDS;
  const px = clamp(
    params.x ?? bounds.x + bounds.width * 0.5,
    bounds.x + 12,
    bounds.x + bounds.width - 12,
  );
  const py = clamp(
    params.y ?? bounds.substrateY - 3,
    bounds.waterlineY + 8,
    bounds.substrateY - 2,
  );
  const hasDish = tank.equipment.some((e) => e.slot === 'feeding_dish');
  const dishCenterX = bounds.x + bounds.width * 0.5;
  const inDish = hasDish && Math.abs(px - dishCenterX) <= 22;

  tank.pellets.push({
    id: params.pelletId,
    foodItemId: foodDef.itemId,
    inFeedingDish: inDish,
    x: Math.round(px),
    y: Math.round(py),
    bitesRemaining: 3,
    spawnedAt: params.nowIso,
    lastEatenByShrimpId: null,
  });
  return true;
}

export function applyEatPellet(
  tank: TankState,
  pelletId: string,
  shrimpId: string,
): boolean {
  const idx = tank.pellets.findIndex((p) => p.id === pelletId);
  const shrimp = tank.shrimp.find((s) => s.id === shrimpId && s.status !== 'dead');
  if (idx === -1 || !shrimp) return false;

  const pellet = tank.pellets[idx]!;
  const foodDef = getConsumableDef(pellet.foodItemId);
  shrimp.foodLevel = clamp(shrimp.foodLevel + (foodDef?.foodNutrition ?? 24), 0, 100);
  pellet.bitesRemaining -= 1;
  pellet.lastEatenByShrimpId = shrimp.id;
  if (pellet.bitesRemaining <= 0) {
    tank.pellets.splice(idx, 1);
  }
  return true;
}

export function applyScrapeAlgae(tank: TankState, amount?: number): void {
  const amt = clamp(amount ?? 18, 2, 40);
  tank.chemistry.algaeLevel = clamp(tank.chemistry.algaeLevel - amt, 0, 100);
  tank.chemistry.waterClarity = clamp(tank.chemistry.waterClarity + amt * 0.15, 0, 100);
}

/**
 * Full substrate tear-down & reset: replaces bed, restarts soil leach window for active soil,
 * disturbs ~35% of biofilter colonies, and stresses any living residents (+20 stress).
 */
export function applyResetSubstrate(tank: TankState, substrateId: string): boolean {
  const sub = getSubstrateDef(substrateId);
  if (!sub) return false;
  const bioCap = getFilterBioCapacity(tank);
  tank.substrateId = sub.substrateId;
  tank.chemistry.soilBuffering = sub.type === 'active' ? 100 : 0;
  tank.chemistry.soilLeachHours = sub.type === 'active' ? sub.leachHours : 0;
  tank.chemistry.aobColony = clamp(tank.chemistry.aobColony * 0.65, 2, bioCap);
  tank.chemistry.nobColony = clamp(tank.chemistry.nobColony * 0.65, 2, bioCap);
  tank.chemistry.isCycled = isTankCycled(tank);
  for (const s of tank.shrimp) {
    if (s.status !== 'dead') {
      s.stress = clamp(s.stress + 20, 0, 100);
    }
  }
  return true;
}

/**
 * Pro UGF Box Modular Hot-Swap: swaps out the spent soil box with a pre-cycled active soil
 * charge in minutes — zero ammonia leach, zero biofilter disturbance, zero colony stress!
 */
export function applyHotSwapUgf(tank: TankState, substrateId: string): boolean {
  const filter = tank.equipment.find((e) => e.slot === 'filter');
  const eqDef = filter ? getEquipmentDef(filter.itemId) : undefined;
  if (!eqDef?.enablesHotSwap) return false;

  const sub = getSubstrateDef(substrateId);
  if (!sub || sub.type !== 'active') return false;

  tank.substrateId = sub.substrateId;
  tank.chemistry.soilBuffering = 100;
  tank.chemistry.soilLeachHours = 0; // pre-cycled spare box -> zero ammonia leach spike!
  return true;
}

/**
 * Applies stress relief from Prime/dechlorinator conditioning during a tap water change.
 */
export function applyDechlorinatorRelief(tank: TankState): void {
  const relief = getConsumableDef('chem_dechlorinator')?.stressReduction ?? 8;
  for (const s of tank.shrimp) {
    if (s.status !== 'dead') {
      s.stress = clamp(s.stress - relief, 0, 100);
    }
  }
}

/**
 * Installs (or swaps) a hardware item into its tank slot, clamping target temperature
 * to the equipment's specification.
 */
export function applyInstallEquipment(
  tank: TankState,
  params: { id: string; itemId: string; targetTemp?: number; nowIso: string },
): { ok: true; installed: InstalledEquipment } | { ok: false; error: string } {
  const eqDef = getEquipmentDef(params.itemId);
  if (!eqDef) return { ok: false, error: 'Unknown equipment item' };

  const targetTemp = eqDef.tempControl
    ? clamp(
        params.targetTemp ?? (eqDef.slot === 'heater' ? 25 : 21),
        eqDef.minTargetTemp ?? (eqDef.slot === 'heater' ? 22 : 19),
        eqDef.maxTargetTemp ?? (eqDef.slot === 'heater' ? 29.5 : 23),
      )
    : null;

  tank.equipment = tank.equipment.filter((e) => e.slot !== eqDef.slot);
  const installed: InstalledEquipment = {
    id: params.id,
    slot: eqDef.slot,
    itemId: eqDef.itemId,
    targetTemp,
    installedAt: params.nowIso,
  };
  tank.equipment.push(installed);
  return { ok: true, installed };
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
): { ok: true } | { ok: false; error: string } {
  const heater = tank.equipment.find((e) => e.slot === 'heater');
  const cooler = tank.equipment.find(
    (e) => e.slot === 'cooler' && getEquipmentDef(e.itemId)?.tempControl,
  );

  if (!heater && !cooler) {
    return { ok: false, error: 'No adjustable heater or chiller installed' };
  }

  const clampFor = (eq: InstalledEquipment): number => {
    const def = getEquipmentDef(eq.itemId);
    const min = def?.minTargetTemp ?? (eq.slot === 'heater' ? 22 : 19);
    const max = def?.maxTargetTemp ?? (eq.slot === 'heater' ? 29.5 : 23);
    return clamp(targetTemp, min, max);
  };

  if (slot === 'heater') {
    if (!heater) return { ok: false, error: 'No adjustable heater installed' };
    heater.targetTemp = clampFor(heater);
    return { ok: true };
  }
  if (slot === 'cooler') {
    if (!cooler) return { ok: false, error: 'No adjustable chiller installed' };
    cooler.targetTemp = clampFor(cooler);
    return { ok: true };
  }

  if (heater && cooler) {
    const heaterDef = getEquipmentDef(heater.itemId);
    const coolerDef = getEquipmentDef(cooler.itemId);
    const hMin = heaterDef?.minTargetTemp ?? 22;
    const cMax = coolerDef?.maxTargetTemp ?? 23;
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
    return { ok: true };
  }

  if (heater) heater.targetTemp = clampFor(heater);
  if (cooler) cooler.targetTemp = clampFor(cooler);
  return { ok: true };
}

/**
 * Adds a natural botanical (Catappa leaf, Alder cones, Cholla wood) with its catalog duration.
 */
export function applyAddBotanical(
  tank: TankState,
  params: { id: string; itemId: string; nowIso: string; nowMs: number },
): { ok: true } | { ok: false; error: string } {
  const def = getConsumableDef(params.itemId);
  if (!def || def.category !== 'botanical') {
    return { ok: false, error: 'Invalid botanical item' };
  }
  const days = def.durationDays ?? 7;
  const expiresAt = new Date(params.nowMs + days * 24 * 3_600_000).toISOString();
  tank.botanicals.push({
    id: params.id,
    itemId: def.itemId,
    addedAt: params.nowIso,
    expiresAt,
  });
  return { ok: true };
}

/**
 * Pure 1Hz client-side timer tick for TankSnapshot:
 * expires finished drip acclimation cups, expired botanicals, and spoiled pellets locally
 * without leaking or modifying authoritative water chemistry.
 */
export function tickTankSnapshotTimers(
  snapshot: TankSnapshot,
  nowMs: number,
): {
  snapshot: TankSnapshot;
  changed: boolean;
  acclimationCompleted: boolean;
  pelletsSpoiled: boolean;
} {
  let acclimationCompleted = false;
  let shrimpChanged = false;
  const nextShrimp = snapshot.shrimp.map((s) => {
    if (s.acclimatingUntil && Date.parse(s.acclimatingUntil) <= nowMs) {
      shrimpChanged = true;
      acclimationCompleted = true;
      return { ...s, acclimatingUntil: null };
    }
    return s;
  });

  let pelletsSpoiled = false;
  const nextPellets = snapshot.pellets.filter((p) => {
    const foodDef = getConsumableDef(p.foodItemId);
    const spoilHours = foodDef?.spoilageHours === undefined ? 2 : foodDef.spoilageHours;
    if (spoilHours === null) return true;
    const ageHours = Math.max(0, nowMs - Date.parse(p.spawnedAt)) / 3_600_000;
    if (ageHours >= spoilHours) {
      pelletsSpoiled = true;
      return false;
    }
    return true;
  });

  const nextBotanicals = snapshot.botanicals.filter((b) => Date.parse(b.expiresAt) > nowMs);
  const botanicalsChanged = nextBotanicals.length !== snapshot.botanicals.length;

  const changed = shrimpChanged || pelletsSpoiled || botanicalsChanged;
  if (!changed) {
    return { snapshot, changed: false, acclimationCompleted: false, pelletsSpoiled: false };
  }

  return {
    snapshot: {
      ...snapshot,
      shrimp: shrimpChanged ? nextShrimp : snapshot.shrimp,
      pellets: pelletsSpoiled ? nextPellets : snapshot.pellets,
      botanicals: botanicalsChanged ? nextBotanicals : snapshot.botanicals,
    },
    changed: true,
    acclimationCompleted,
    pelletsSpoiled,
  };
}
