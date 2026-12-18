import {
  getConsumableDef,
  getDecorItem,
  getEquipmentDef,
  getSpeciesDef,
  getSubstrateDef,
  getVesselDef,
} from '../catalog/index.js';
import type { FoodPellet, TankState } from '../types/index.js';
import { cloneTankState } from './clone.js';
import {
  BRACKISH_TDS_THRESHOLD,
  CYCLED_AOB_MIN,
  CYCLED_BRACKISH_MIN,
  CYCLED_NH3_MAX,
  CYCLED_NO2_MAX,
  CYCLED_NOB_MIN,
  EXUVIA_RECYCLE_HOURS,
  NITRIFIER_STALL_THRESHOLD,
  clamp,
} from './constants.js';

export function getCycledColonyThreshold(tds: number): { aobMin: number; nobMin: number } {
  // Brackish Opae Ula ecospheres carry tiny bioloads and run without a filter (20-colony cap),
  // so they reach the cycled threshold at 16/16 instead of 80/80. Documented in SIMULATION.md §2.
  if (tds >= BRACKISH_TDS_THRESHOLD) {
    return { aobMin: CYCLED_BRACKISH_MIN, nobMin: CYCLED_BRACKISH_MIN };
  }
  return { aobMin: CYCLED_AOB_MIN, nobMin: CYCLED_NOB_MIN };
}

export function isTankCycled(tank: TankState): boolean {
  const c = tank.chemistry;
  const { aobMin, nobMin } = getCycledColonyThreshold(c.tds);
  return (
    c.aobColony >= aobMin &&
    c.nobColony >= nobMin &&
    c.ammonia < CYCLED_NH3_MAX &&
    c.nitrite < CYCLED_NO2_MAX
  );
}

export function getPelletSpoilHours(foodItemId: string): number | null {
  const foodDef = getConsumableDef(foodItemId);
  return foodDef?.spoilageHours === undefined ? 2 : foodDef.spoilageHours;
}

export function isPelletSpoiled(
  pellet: Pick<FoodPellet, 'foodItemId' | 'spawnedAt'>,
  nowMs: number,
): boolean {
  const spoilHours = getPelletSpoilHours(pellet.foodItemId);
  if (spoilHours === null) return false;
  const ageHours = Math.max(0, nowMs - Date.parse(pellet.spawnedAt)) / 3_600_000;
  return ageHours >= spoilHours;
}

export function getFilterBioCapacity(tank: TankState): number {
  const filter = tank.equipment.find((e) => e.slot === 'filter');
  if (!filter) return 20; // Without a filter, bacteria cap at 20
  return getEquipmentDef(filter.itemId)?.bioCapacity ?? 20;
}

export function hasSpongeFilter(tank: TankState): boolean {
  const filter = tank.equipment.find((e) => e.slot === 'filter');
  if (!filter) return false;
  return getEquipmentDef(filter.itemId)?.isSeedableSponge === true;
}

export function hasMatureSpongeFilter(tank: TankState): boolean {
  return hasSpongeFilter(tank) && tank.chemistry.isCycled && tank.chemistry.aobColony >= CYCLED_AOB_MIN;
}

/**
 * $0 sponge filter maintenance: gently rinses detritus in old tank water,
 * restoring clarity and trimming algae without disturbing nitrifying colonies.
 */
export function applyRinseSponge(tank: TankState): { tank: TankState; ok: boolean } {
  if (!hasSpongeFilter(tank)) return { tank, ok: false };
  const next = cloneTankState(tank);
  next.chemistry.waterClarity = clamp(next.chemistry.waterClarity + 12, 0, 100);
  next.chemistry.algaeLevel = clamp(next.chemistry.algaeLevel - 5, 0, 100);
  next.chemistry.biofilm = clamp(next.chemistry.biofilm + 4, 0, 100);
  return { tank: next, ok: true };
}

export interface SpongeSeedResult {
  tank: TankState;
  donorTank?: TankState;
  efficiency: number;
  phGap: number;
  transferredColony: number;
}

/**
 * Squeezing a mature sponge filter from a cycled tank transfers AOA/comammox/AOB & NOB.
 * Accounts for microbial pH affinity: transferring an alkaline Neocaridina sponge (pH 7.6)
 * into an acidic Caridina aquasoil tank (pH 5.8) shocks alkaline-adapted microbes and
 * reduces transfer efficiency to ~30% until acid-adapted AOA establish.
 */
export function applySpongeSeeding(target: TankState, donor?: TankState): SpongeSeedResult {
  const nextTarget = cloneTankState(target);
  const bioCap = getFilterBioCapacity(nextTarget);
  const seedCap = Math.min(bioCap, CYCLED_AOB_MIN - 15);

  const donorPh = donor ? donor.chemistry.biofilterPhAffinity : nextTarget.chemistry.ph;
  const phGap = Math.abs(donorPh - nextTarget.chemistry.ph);
  const efficiency =
    phGap <= 0.6 ? 1.0 : clamp(1.0 - (phGap - 0.6) * 0.64, 0.3, 1.0);

  const colonyTransfer = Math.round(45 * efficiency);
  const biofilmTransfer = Math.round(20 * efficiency);

  const nextAob =
    nextTarget.chemistry.aobColony >= seedCap
      ? nextTarget.chemistry.aobColony
      : Math.min(seedCap, nextTarget.chemistry.aobColony + colonyTransfer);
  const nextNob =
    nextTarget.chemistry.nobColony >= seedCap
      ? nextTarget.chemistry.nobColony
      : Math.min(seedCap, nextTarget.chemistry.nobColony + colonyTransfer);

  nextTarget.chemistry.aobColony = clamp(nextAob, 0, bioCap);
  nextTarget.chemistry.nobColony = clamp(nextNob, 0, bioCap);
  nextTarget.chemistry.biofilm = clamp(nextTarget.chemistry.biofilm + biofilmTransfer, 0, 100);
  nextTarget.chemistry.biofilterPhAffinity = (nextTarget.chemistry.ph + donorPh) / 2;
  nextTarget.chemistry.isCycled = isTankCycled(nextTarget);

  let nextDonor: TankState | undefined;
  if (donor) {
    nextDonor = cloneTankState(donor);
    nextDonor.chemistry.aobColony = Math.max(70, nextDonor.chemistry.aobColony - 8);
    nextDonor.chemistry.nobColony = Math.max(70, nextDonor.chemistry.nobColony - 8);
    nextDonor.chemistry.isCycled = isTankCycled(nextDonor);
  }

  return {
    tank: nextTarget,
    donorTank: nextDonor,
    efficiency,
    phGap,
    transferredColony: colonyTransfer,
  };
}

/**
 * Advances nitrogen cycle (TAN -> NO2 -> NO3), AOA/comammox/AOB & NOB colonies,
 * pH-affinity adaptation, high-ammonia (>5 ppm) nitrifier stall, pellet spoilage,
 * plant nitrate uptake, biofilm, algae, and clarity for a single step of `dtHours`.
 */
export function stepNitrogenAndBiology(
  inputTank: TankState,
  dtHours: number,
  nowMs: number,
): TankState {
  const tank = cloneTankState(inputTank);
  const c = tank.chemistry;
  const vessel = getVesselDef(tank.vesselId);
  const stability = vessel?.stabilityFactor ?? 1.0;
  const substrate = getSubstrateDef(tank.substrateId);

  // 1. Active soil initial ammonia leach
  if (substrate && substrate.type === 'active' && c.soilLeachHours > 0) {
    const leachDt = Math.min(dtHours, c.soilLeachHours);
    c.ammonia = clamp(c.ammonia + (substrate.leachRatePerHour * leachDt) / stability, 0, 8);
    c.soilLeachHours = Math.max(0, c.soilLeachHours - dtHours);
  }

  // 2. Bioload from living & dead shrimp (Opae Ula ecospheres have tiny bioloads)
  let livingCount = 0;
  let deadCount = 0;
  let livingBioloadUnits = 0;
  let amanoAlgaeReduction = 0;
  for (const s of tank.shrimp) {
    if (s.status === 'dead') {
      deadCount += 1;
    } else {
      livingCount += 1;
      const sp = getSpeciesDef(s.speciesId);
      if (sp) {
        amanoAlgaeReduction += sp.algaeReduction;
        livingBioloadUnits += sp.speciesGroup === 'opae_ula' ? 0.18 : 1.0;
      } else {
        livingBioloadUnits += 1.0;
      }
    }
  }
  const wasteNh3 = (livingBioloadUnits * 0.008 + deadCount * 0.14) * (dtHours / stability);
  c.ammonia = clamp(c.ammonia + wasteNh3, 0, 8);

  // 3. Pellet grazing (eating by hungry shrimp) & spoilage (Basic pellets spoil after 2h)
  const hungryLiving = tank.shrimp
    .filter(
      (s) =>
        s.status !== 'dead' &&
        (!s.acclimatingUntil || Date.parse(s.acclimatingUntil) <= nowMs) &&
        s.foodLevel < 88,
    )
    .sort((a, b) => a.foodLevel - b.foodLevel);

  let pelletBiofilmPerHour = 0;
  const halvesSpoilage = tank.equipment.some(
    (e) => getEquipmentDef(e.itemId)?.halvesSpoilage === true,
  );

  const remainingPellets = [];
  for (const pellet of tank.pellets) {
    const foodDef = getConsumableDef(pellet.foodItemId);
    const ageMs = Math.max(0, nowMs - Date.parse(pellet.spawnedAt));
    const ageMinutes = ageMs / 60_000;

    // Hungry shrimp graze ~1 bite every 5 minutes during catch-up (step-size independent)
    while (
      pellet.bitesRemaining > 0 &&
      hungryLiving.length > 0 &&
      ageMinutes >= (4 - pellet.bitesRemaining) * 5
    ) {
      const eater = hungryLiving[0]!;
      eater.foodLevel = clamp(eater.foodLevel + (foodDef?.foodNutrition ?? 24), 0, 100);
      pellet.bitesRemaining -= 1;
      pellet.lastEatenByShrimpId = eater.id;
      if (eater.foodLevel >= 88) {
        hungryLiving.shift();
      } else {
        hungryLiving.sort((a, b) => a.foodLevel - b.foodLevel);
      }
    }

    if (pellet.bitesRemaining <= 0) {
      continue;
    }

    if (isPelletSpoiled(pellet, nowMs)) {
      const dishMult = pellet.inFeedingDish && halvesSpoilage ? 0.5 : 1.0;
      c.ammonia = clamp(c.ammonia + (0.22 * dishMult) / stability, 0, 8);
      c.algaeLevel = clamp(c.algaeLevel + 2.5 * dishMult, 0, 100);
      c.waterClarity = clamp(c.waterClarity - 2.0 * dishMult, 0, 100);
      // Pellet rotted away
    } else {
      if (foodDef?.biofilmBoost) {
        pelletBiofilmPerHour += foodDef.biofilmBoost * 0.25;
      }
      remainingPellets.push(pellet);
    }
  }
  tank.pellets = remainingPellets;

  // 4. Biofilter microbial growth (AOA / comammox Nitrospira / AOB & NOB)
  const bioCap = getFilterBioCapacity(tank);
  const filter = tank.equipment.find((e) => e.slot === 'filter');
  const filterDef = filter ? getEquipmentDef(filter.itemId) : undefined;
  const baseGrowthMult = filterDef?.nitrifierGrowthMult ?? 1.0;
  c.aobColony = clamp(c.aobColony, 0, bioCap);
  c.nobColony = clamp(c.nobColony, 0, bioCap);

  // High TAN or NO2 (>5 ppm) inhibits nitrifiers and stalls the cycle!
  const stallMult =
    c.ammonia > NITRIFIER_STALL_THRESHOLD || c.nitrite > NITRIFIER_STALL_THRESHOLD
      ? 0.25
      : 1.0;

  // Microbial guild pH affinity adaptation (acid-adapted AOA vs alkaline guilds)
  const phMismatch = Math.abs(c.biofilterPhAffinity - c.ph);
  const affinityMult = phMismatch > 0.8 ? 0.65 : 1.0;
  const growthMult = baseGrowthMult * stallMult * affinityMult;

  // Drift biofilter pH affinity gradually toward tank pH as guilds adapt
  c.biofilterPhAffinity = clamp(
    c.biofilterPhAffinity + (c.ph - c.biofilterPhAffinity) * Math.min(1, 0.08 * dtHours),
    4.5,
    9.0,
  );

  // Ammonia oxidizers (AOA / comammox / AOB) convert TAN -> NO2
  const nh3Converted = Math.min(c.ammonia, (c.aobColony / 100) * 0.28 * stallMult * dtHours);
  c.ammonia = clamp(c.ammonia - nh3Converted, 0, 8);
  c.nitrite = clamp(c.nitrite + nh3Converted * 1.15, 0, 8);

  if (c.ammonia > 0.04 || nh3Converted > 0.002) {
    const timeGrowth = (1.1 + Math.min(c.ammonia, 3.0) * 0.5) * growthMult * dtHours;
    const yieldGrowth = nh3Converted * 16 * growthMult;
    c.aobColony = clamp(c.aobColony + timeGrowth + yieldGrowth, 0, bioCap);
  } else if (c.ammonia < 0.02 && livingCount === 0 && c.aobColony > 20) {
    c.aobColony = clamp(c.aobColony - 0.05 * dtHours, 0, bioCap);
  }

  // Nitrite oxidizers (NOB / comammox) convert NO2 -> NO3
  const no2Converted = Math.min(c.nitrite, (c.nobColony / 100) * 0.25 * stallMult * dtHours);
  c.nitrite = clamp(c.nitrite - no2Converted, 0, 8);
  c.nitrate = clamp(c.nitrate + no2Converted * 1.3, 0, 160);

  if (c.nitrite > 0.04 || no2Converted > 0.002) {
    const timeGrowth = (0.95 + Math.min(c.nitrite, 3.0) * 0.45) * growthMult * dtHours;
    const yieldGrowth = no2Converted * 15 * growthMult;
    c.nobColony = clamp(c.nobColony + timeGrowth + yieldGrowth, 0, bioCap);
  } else if (c.nitrite < 0.02 && livingCount === 0 && c.nobColony > 20) {
    c.nobColony = clamp(c.nobColony - 0.05 * dtHours, 0, bioCap);
  }

  // 5. Live plants nitrate absorption (requires an LED light enabled via equipment catalog)
  const hasPlantLight = tank.equipment.some(
    (e) => getEquipmentDef(e.itemId)?.enablesPlantNitrate === true,
  );
  const hasLight = tank.equipment.some((e) => e.slot === 'light');
  let plantNitratePerDay = 0;
  let decorBiofilmPerHour = 0;
  let decorAlgaeReduction = 0;
  for (const d of tank.decor) {
    const def = getDecorItem(d.itemId);
    if (!def) continue;
    plantNitratePerDay += def.nitrateAbsorption * (hasPlantLight ? 1.0 : 0.0);
    decorBiofilmPerHour += def.biofilmBonus;
    decorAlgaeReduction += def.algaeReductionBonus;
  }
  c.nitrate = clamp(c.nitrate - (plantNitratePerDay / 24) * dtHours, 0, 160);

  // 6. Biofilm growth (filter + decor + active botanicals - grazing by shrimp)
  let equipBiofilm = 0;
  for (const eq of tank.equipment) {
    equipBiofilm += getEquipmentDef(eq.itemId)?.biofilmBonus ?? 0;
  }
  let botanicalBiofilm = 0;
  for (const bot of tank.botanicals) {
    if (Date.parse(bot.expiresAt) > nowMs) {
      botanicalBiofilm += getConsumableDef(bot.itemId)?.biofilmBoost ?? 0;
    }
  }
  const grazingDrain = livingCount * 0.07;
  const netBiofilm =
    (0.35 + equipBiofilm + decorBiofilmPerHour + botanicalBiofilm + pelletBiofilmPerHour - grazingDrain) *
    dtHours;
  c.biofilm = clamp(c.biofilm + netBiofilm, 0, 100);

  // 7. Algae & Water Clarity
  const lightAlgaeBase = hasLight ? 0.45 : 0.22;
  const nitrateAlgaeBoost = Math.min(c.nitrate / 40, 1.5) * 0.35;
  const algaeReductionFactor = clamp(1 - amanoAlgaeReduction - decorAlgaeReduction, 0.2, 1.0);
  c.algaeLevel = clamp(
    c.algaeLevel + (lightAlgaeBase + nitrateAlgaeBoost) * algaeReductionFactor * dtHours,
    0,
    100,
  );

  // Water clarity recovers with HOB/filter, degrades with high TAN/algae
  const clarityRecovery = (filterDef?.clarityRecoveryPerHour ?? (filter ? 0.9 : -0.3)) * dtHours;
  const clarityPenalty = (c.ammonia > 0.5 ? 2.5 : 0) * dtHours + (c.algaeLevel > 65 ? 0.4 : 0) * dtHours;
  c.waterClarity = clamp(c.waterClarity + clarityRecovery - clarityPenalty, 15, 100);

  // Exuviae remain on the substrate for calcium recycling before dissolving
  const exuviaCutoffMs = nowMs - EXUVIA_RECYCLE_HOURS * 3_600_000;
  tank.exuviae = (tank.exuviae ?? []).filter((e) => Date.parse(e.spawnedAt) > exuviaCutoffMs);

  // Update cycled flag
  c.isCycled = isTankCycled(tank);
  return tank;
}
